export const sql = `
create table deck.edit_bytes (
  deck text not null references deck.doom (id) on delete cascade,
  account text references session.account (email) on delete set null,
  bytes bigint not null,
  unique (deck, account)
);
create index edit_bytes_account on deck.edit_bytes (account);
insert into deck.edit_bytes (deck, account, bytes) select id, owner, stored from deck.doom where stored > 0;
grant select, insert, update on deck.edit_bytes to deck;
alter table deck.media add column account text references session.account (email) on delete set null;
update deck.media m set account = o.owner from deck.doom o where o.id = m.deck;
create index media_account on deck.media (account);
alter table deck.logo_find add column used timestamptz not null default now();
update deck.logo_find set used = checked;
create index logo_find_used on deck.logo_find (used);
grant delete on deck.logo_find, deck.logo_file to deck;
`
