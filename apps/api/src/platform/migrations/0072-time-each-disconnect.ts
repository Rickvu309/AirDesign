export const sql = `
alter table session.oauth_grant add column disconnected timestamptz;
`
