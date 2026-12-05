export const sql = `
alter table deck.media add column claims integer not null default 1;
grant update (claims) on deck.media to deck;
`
