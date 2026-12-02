export const sql = `
create index aira_turn_open_started on session.aira_turn (started) where outcome = 'open';
`
