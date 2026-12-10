export const sql = `
alter table session.aira_ledger add column mailbox text;
create index aira_ledger_mailbox on session.aira_ledger (mailbox, monday) where mailbox is not null;
create index aira_ledger_monday on session.aira_ledger (monday);
alter table deck.doom add column stored bigint not null default 0;
`
