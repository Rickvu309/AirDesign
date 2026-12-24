export const sql = `
create table session.feedback_change (
  id bigint generated always as identity primary key,
  feedback uuid not null references session.feedback (id) on delete cascade,
  once text not null,
  at timestamptz not null,
  handled boolean not null,
  admin text not null check (length(admin) <= 254),
  unique (feedback, once)
);
create index feedback_change_latest on session.feedback_change (feedback, id desc);
grant select, insert on session.feedback_change to session;
grant usage, select on sequence session.feedback_change_id_seq to session;
`
