export const sql = `
create table deck.agent_call (
  once text primary key,
  agent text not null,
  call text not null,
  at timestamptz not null
);
create index agent_call_sent on deck.agent_call (agent, call, at);
create index agent_call_age on deck.agent_call (at);
grant select, insert, update, delete on deck.agent_call to deck;
`
