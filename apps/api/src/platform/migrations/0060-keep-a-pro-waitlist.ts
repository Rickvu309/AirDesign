export const sql = `
create table session.waitlist (
  leave text primary key check (length(leave) = 64),
  email text not null check (length(email) <= 254),
  joined timestamptz not null default now()
);
create index waitlist_email on session.waitlist (email);
create table session.waitlist_ask (
  source text not null check (length(source) <= 64),
  asked timestamptz not null default now()
);
create index waitlist_ask_asked on session.waitlist_ask (asked);
create index waitlist_ask_source on session.waitlist_ask (source, asked);
grant select, insert, delete on session.waitlist, session.waitlist_ask to session;
create or replace function session.delete_account(address text) returns void
language plpgsql security definer set search_path = pg_catalog as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(address, 0));
  perform email from session.account where email = address for update;
  insert into deck.original_delete (key, owner, expires)
    select media.key, address, now() + interval '15 minutes' from deck.media
    where media.deck in (select id from deck.doom where owner = address)
    on conflict (key) do nothing;
  delete from deck.media
    where deck in (select id from deck.doom where owner = address);
  insert into deck.original_delete (key, owner, expires)
    select media.key, address, now() + interval '15 minutes' from deck.template_media media
    where media.template_id in (select id from deck.template where owner = address)
    on conflict (key) do nothing;
  delete from deck.template where owner = address;
  delete from deck.template_share where email = address;
  delete from deck.deck_share where email = address
    or deck_id in (select id from deck.doom where owner = address);
  delete from deck.invite_mail
    where email = address or (owner = address and sent_at < now() - interval '24 hours');
  update deck.invite_mail set owner = '', target = '', email = '' where owner = address;
  delete from session.oauth_token where grant_id in (select id from session.oauth_grant where principal = address);
  delete from session.oauth_grant where principal = address;
  delete from session.access where email = address;
  delete from session.code where email = address;
  delete from session.sent where email = address;
  delete from session.aira_turn where email = address;
  delete from session.aira_ledger where email = address;
  delete from session.waitlist where email = address;
  delete from session.account where email = address;
end
$$;
`
