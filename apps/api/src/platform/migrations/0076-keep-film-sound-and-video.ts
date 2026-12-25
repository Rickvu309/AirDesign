export const sql = `
alter table deck.media add column film jsonb;
alter table deck.original_delete add column arriving boolean not null default false;
`
