export const sql = `
alter table session.sent add column first boolean not null default false;
alter table session.code add column first boolean not null default false;
`
