export const sql = `
create table session.aira_spend (
  monday timestamptz not null,
  who text not null,
  box text not null,
  spent bigint not null,
  since timestamptz not null,
  primary key (monday, who)
);
create index aira_spend_box on session.aira_spend (box, monday);
grant select, insert, update, delete on session.aira_spend to session;
insert into session.aira_spend (monday, who, box, spent, since)
  select monday, encode(sha256(convert_to(email, 'UTF8')), 'hex'),
    encode(sha256(convert_to(coalesce(mailbox, lower(email)), 'UTF8')), 'hex'), spent + hold, '-infinity'
  from session.aira_ledger
  where monday >= date_trunc('week', now() at time zone 'UTC') at time zone 'UTC';
alter table session.account add column created timestamptz not null default '-infinity';
alter table session.account alter column created set default now();
`
