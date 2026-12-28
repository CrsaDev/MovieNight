create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create table movienight.movies (
  id text primary key,
  film jsonb not null,
  votes integer not null,
  title text not null,
  tags text[] not null,
  refreshed timestamptz not null default now()
);
create index movies_rank on movienight.movies(votes desc, id);
create table movienight.import_state (
  singleton boolean primary key default true check(singleton),
  endpoint text,
  ticket uuid,
  cursor_id int not null default 0,
  due timestamptz not null default now()
);
insert into movienight.import_state default values;
alter table movienight.movies enable row level security;
alter table movienight.import_state enable row level security;
revoke all on movienight.movies, movienight.import_state from public, anon, authenticated;
grant select,insert,update on movienight.movies to service_role;
grant select,update on movienight.import_state to service_role;

-- A one-use ticket authorizes each batch. No project key in jobs or URLs.
create function movienight.tick() returns void language plpgsql security definer set search_path='' as $$
declare job movienight.import_state;
begin
  update movienight.import_state set ticket=gen_random_uuid(),due=now()+interval '2 minutes'
  where singleton and endpoint is not null and due<=now() returning * into job;
  if found then
    perform net.http_post(url:=job.endpoint, body:='{}'::jsonb,
      headers:=jsonb_build_object('Content-Type','application/json','x-mn-ticket',job.ticket),
      timeout_milliseconds:=60000);
  end if;
end $$;
revoke all on function movienight.tick() from public, anon, authenticated;
grant execute on function movienight.tick() to service_role;
create function public.mn_claim(p_ticket uuid) returns integer language sql security invoker set search_path='' as $$
  update movienight.import_state set ticket=null
  where ticket=p_ticket and due>now() returning cursor_id
$$;
create function public.mn_ingest(p_cursor integer, p_next integer, p_items jsonb)
returns void language plpgsql security invoker set search_path='' as $$
begin
  update movienight.import_state set cursor_id=p_next,
    due=case when p_next=0 then now()+interval '7 days' else now() end
    where singleton and cursor_id=p_cursor and ticket is null;
  if not found then return; end if;
  insert into movienight.movies(id,film,votes,title,tags)
    select item->>'id',item-'votes',(item->>'votes')::int,lower(item->>'title'),
      array(select jsonb_array_elements_text(item->'genres'))
    from jsonb_array_elements(p_items) as item
    on conflict(id) do update set film=excluded.film,votes=excluded.votes,
      title=excluded.title,tags=excluded.tags,refreshed=now();
  perform movienight.tick();
end $$;

-- Weighted sampling without replacement. A vote cap keeps lesser-known titles in play.
create function public.mn_movies(p_mode text,p_tags text[],p_ids text[],p_query text,p_offset integer,p_limit integer)
returns setof jsonb language sql stable security invoker set search_path='' as $$
  select film from movienight.movies
  where (cardinality(p_tags)=0 or tags && p_tags)
    and (p_mode<>'ids' or id=any(p_ids))
    and (p_query='' or strpos(title,lower(p_query))>0)
  order by case when p_mode='random' then -ln(1-random())/sqrt(least(votes,10000)+1) end,
    case when p_query<>'' and title=lower(p_query) then 0 else 1 end, votes desc,id
  limit least(p_limit,500) offset greatest(0,p_offset)
$$;
revoke execute on function public.mn_claim(uuid),public.mn_ingest(integer,integer,jsonb),
  public.mn_movies(text,text[],text[],text,integer,integer) from public,anon,authenticated;
grant execute on function public.mn_claim(uuid),public.mn_ingest(integer,integer,jsonb),
  public.mn_movies(text,text[],text[],text,integer,integer) to service_role;
select cron.schedule('movienight-catalog','*/5 * * * *','select movienight.tick()');
