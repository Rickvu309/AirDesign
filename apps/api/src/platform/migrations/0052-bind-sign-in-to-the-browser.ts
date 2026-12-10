export const sql = `
alter table session.sent add column browser text;
alter table session.sent add column mailbox text;
alter table session.sent add column source text;
alter table session.code add column browser text;
alter table session.code add column missed timestamptz;
create index sent_issued on session.sent (issued);
create index sent_mailbox on session.sent (mailbox, issued);
create index sent_source on session.sent (source, issued);
`
