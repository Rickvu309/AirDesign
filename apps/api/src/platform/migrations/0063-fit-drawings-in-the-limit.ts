export const sql = `
alter table deck.media add column fits boolean not null default false;
alter table deck.media alter column fits set default true;
alter table deck.template_media add column view_bytes bigint not null default 0;
alter table deck.template_media add column fits boolean not null default false;
alter table deck.template_media alter column fits set default true;
grant update (view_bytes) on deck.template_media to deck;
`
