export const sql = `
create table deck.agent_reach (since timestamptz not null);
insert into deck.agent_reach (since) values (now());
grant select on deck.agent_reach to deck;
create table deck.agent_scope (
  scope text primary key,
  account text not null references session.account (email) on delete cascade,
  listed boolean not null default false,
  templates boolean not null default false,
  lost boolean not null,
  touched timestamptz not null
);
create index agent_scope_account on deck.agent_scope (account, touched);
grant select, insert, update on deck.agent_scope to deck;
create table deck.agent_read (
  scope text not null references deck.agent_scope (scope) on delete cascade,
  deck text not null,
  made boolean not null,
  primary key (scope, deck)
);
grant select, insert, delete on deck.agent_read to deck;
create table deck.agent_run_read (
  deck text not null references deck.doom (id) on delete cascade,
  run text not null,
  account text not null references session.account (email) on delete cascade,
  source text references deck.doom (id) on delete set null,
  template boolean not null,
  readers integer,
  primary key (deck, run)
);
create index agent_run_read_source on deck.agent_run_read (source);
grant select, insert on deck.agent_run_read to deck;
`
