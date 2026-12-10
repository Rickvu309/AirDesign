export const sql = `
alter table deck.invite_mail add column mailbox text;
create index invite_mail_mailbox on deck.invite_mail (mailbox, sent_at);
create index invite_mail_sent on deck.invite_mail (sent_at);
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
  delete from session.account where email = address;
end
$$;
`
