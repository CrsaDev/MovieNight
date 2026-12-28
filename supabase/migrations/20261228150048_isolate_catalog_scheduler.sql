-- New projects install pg_net in extensions directly. The first deployment
-- also moved its fresh pg_net installation from public to extensions.
-- Never reinstall an existing extension when replaying this migration.
revoke usage on schema net from public, anon, authenticated;
