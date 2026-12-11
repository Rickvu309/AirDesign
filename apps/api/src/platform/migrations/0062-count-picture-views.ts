export const sql = `
alter table deck.media add column view_bytes bigint not null default 0;
grant update (view_bytes) on deck.media to deck;
`
