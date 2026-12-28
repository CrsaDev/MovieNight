-- Only the Edge Function may read a room or advance its version.
create schema if not exists movienight;
revoke all on schema movienight from public, anon, authenticated;
create table if not exists movienight.rooms (
  code text primary key check (code ~ '^[A-Z0-9]{6}$'),
  version integer not null check (version > 0),
  expires bigint not null,
  state jsonb not null check (state->>'code' = code and state ? 'channel')
);
create index if not exists rooms_expiry on movienight.rooms(expires);
alter table movienight.rooms enable row level security;
revoke all on movienight.rooms from public, anon, authenticated;
grant usage on schema movienight to service_role;
grant select, insert, update, delete on movienight.rooms to service_role;

create or replace function public.mn_read(p_code text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('version', version, 'expires', expires, 'state', state::text)
  from movienight.rooms where code = p_code
$$;

create or replace function public.mn_prune(p_now bigint)
returns void language sql security invoker set search_path = '' as $$
  delete from movienight.rooms where expires <= p_now
$$;

-- An outdated writer returns false and the Edge Function replays the action
-- on the newest state. Never replace a room that has reused the same code.
create or replace function public.mn_write(p_code text, p_expected integer, p_value jsonb, p_channel uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  next_state jsonb := (p_value->>'state')::jsonb;
  next_expiry bigint := (p_value->>'expires')::bigint;
begin
  if p_value is null then
    delete from movienight.rooms where code = p_code and version = p_expected
      and state->>'channel' = p_channel::text;
  elsif (p_value->>'version')::integer is distinct from p_expected + 1
     or next_state->>'channel' is distinct from p_channel::text then
    return false;
  elsif p_expected = 0 then
    insert into movienight.rooms(code, version, expires, state)
    values (p_code, 1, next_expiry, next_state) on conflict (code) do nothing;
  else
    update movienight.rooms set version = version + 1, expires = next_expiry, state = next_state
    where code = p_code and version = p_expected and state->>'channel' = p_channel::text;
  end if;
  return found;
end
$$;

-- Broadcast only a revision on an opaque per-room topic. Clients must
-- request their personal view from the Edge Function after each change.
create or replace function movienight.notify_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform realtime.send(jsonb_build_object('version', old.version + 1),
      'changed', 'mn:' || (old.state->>'channel'), false);
  else
    perform realtime.send(jsonb_build_object('version', new.version),
      'changed', 'mn:' || (new.state->>'channel'), false);
  end if;
  return null;
end
$$;
drop trigger if exists mn_room_updated on movienight.rooms;
create trigger mn_room_updated after update or delete on movienight.rooms
for each row execute function movienight.notify_change();

revoke all on function movienight.notify_change() from public, anon, authenticated;
revoke all on function public.mn_read(text), public.mn_write(text,integer,jsonb,uuid),
  public.mn_prune(bigint) from public, anon, authenticated;
grant execute on function public.mn_read(text), public.mn_write(text,integer,jsonb,uuid),
  public.mn_prune(bigint) to service_role;
