export const sql = `
alter table session.oauth_client add column registered timestamptz not null default now();
create index oauth_client_registered on session.oauth_client (registered);
create function session.sweep_unused_clients() returns void
language sql security definer set search_path = pg_catalog as $$
  delete from session.oauth_client client
  where client.id not like 'https://%'
    and client.registered < now() - interval '7 days'
    and not exists (select 1 from session.oauth_grant used where used.client_id = client.id)
$$;
revoke all on function session.sweep_unused_clients() from public;
grant execute on function session.sweep_unused_clients() to session;
`
