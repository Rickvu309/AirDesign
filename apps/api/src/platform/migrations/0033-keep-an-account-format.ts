export const sql = `
create table deck.account_format (
  owner text primary key references session.account (email) on delete cascade,
  format text not null check (format in ('wide', 'standard'))
);
grant select, insert, update on deck.account_format to deck;
`
