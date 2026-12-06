export const sql = `
create table deck.image_upload (
  hash text primary key,
  deck text not null references deck.doom (id) on delete cascade,
  email text not null references session.account (email) on delete cascade,
  expires timestamptz not null
);
grant select, insert, delete on deck.image_upload to deck;
`
