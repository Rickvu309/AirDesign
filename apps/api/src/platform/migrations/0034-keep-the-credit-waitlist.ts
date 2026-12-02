export const sql = `
alter table session.credits add column waitlisted boolean not null default false;
`
