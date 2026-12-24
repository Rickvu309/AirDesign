export const sql = `
alter table session.credits add column waitlisted_at timestamptz;
`
