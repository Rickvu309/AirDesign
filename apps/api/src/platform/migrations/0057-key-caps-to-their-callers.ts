export const sql = `
alter table session.account add column browsers text[] not null default '{}';
alter table session.oauth_client add column source text;
create index oauth_client_source on session.oauth_client (source, registered);
alter table deck.invite_mail add column sender text;
update deck.invite_mail set sender = lower(owner) where owner <> '';
create or replace function session.sweep_unused_clients() returns void
language sql security definer set search_path = pg_catalog as $$
  delete from session.oauth_client client
  where client.registered < now() - interval '7 days'
    and not exists (select 1 from session.oauth_grant used where used.client_id = client.id)
$$;
`
