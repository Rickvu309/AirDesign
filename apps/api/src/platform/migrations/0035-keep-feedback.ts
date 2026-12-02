export const sql = `
create table session.feedback (
  id uuid primary key default gen_random_uuid(),
  email text not null references session.account (email) on delete cascade,
  text text not null,
  sender text not null check (sender in ('person', 'agent')),
  deck text,
  page text check (page in ('home', 'editor')),
  app_commit text not null,
  at timestamptz not null default now(),
  agent_once text,
  available_at timestamptz not null default now(),
  linear_issue uuid,
  unique (email, agent_once)
);
create index feedback_limit on session.feedback (email, at);
create index feedback_pending on session.feedback (available_at, id) where linear_issue is null;
grant select, insert, update on session.feedback to session;
`
