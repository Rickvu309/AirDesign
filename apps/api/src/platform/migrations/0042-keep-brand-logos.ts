export const sql = `
create table deck.logo_file (
  sha256 text primary key,
  type text not null,
  bytes bytea not null check (octet_length(bytes) < 10485760),
  width integer not null,
  height integer not null,
  alpha boolean not null
);
create table deck.logo_find (
  key text primary key,
  checked timestamptz not null,
  found jsonb not null
);
grant select, insert, update on deck.logo_file to deck;
grant select, insert, update on deck.logo_find to deck;
`
