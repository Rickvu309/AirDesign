export const sql = `
alter table session.credit_history
  add column kind text not null default 'reset',
  add column note text check (length(note) <= 140),
  add column admin text check (length(admin) <= 254),
  add column takes bigint references session.credit_history (id) on delete cascade;
alter table session.credit_history drop constraint credit_history_cents_check;
alter table session.credit_history add constraint credit_history_kind check (
  (kind = 'reset' and cents = -500 and note is null and admin is null and takes is null)
  or (kind = 'added' and cents between 1 and 10000 and admin is not null and takes is null)
  or (kind = 'taken back' and cents < 0 and note is null and admin is not null and takes is not null)
);
create index credit_history_takes on session.credit_history (takes) where takes is not null;
`
