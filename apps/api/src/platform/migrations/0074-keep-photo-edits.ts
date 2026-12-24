export const sql = `
create table deck.media_edit (
  deck text not null,
  sha256 text not null,
  original text not null,
  recipe jsonb not null,
  primary key (deck, sha256),
  check (sha256 <> original),
  foreign key (deck, sha256) references deck.media (deck, sha256) on delete cascade,
  foreign key (deck, original) references deck.media (deck, sha256) deferrable initially deferred
);
create index media_edit_original on deck.media_edit (deck, original);
grant select, insert, update on deck.media_edit to deck;
`
