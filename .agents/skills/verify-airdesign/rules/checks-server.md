# Checks on agents, Aira stop, the Aira loop, usage, OAuth, layer removal and deck wakes

## agents

The server names the agent from its credential, a run holds and stops only its own agent's writes, and an agent never silently overwrites a person's text it did not read. On a Doom deck the run is the agent's turn: a refused call leaves every run where it was, and only a start or a stop ends a run. Leaves out `get_app_state`, structural intents, and one agent running two prompts at once. The replay drives the agent tools over an in-memory host: `apps/api/src/agents.test.ts` holds the server naming the agent and hosting its runs (`caller`, `mcpRoute`, `agentHost`), `apps/api/src/account/admit.test.ts` its call limits, and `apps/api/src/agent-reads.test.ts` the agent's reads on Postgres (`lastAgentRead`, `rememberAgentRead`, `personRevs`) with `agentHost`'s edit refusals and run lookup.

## stop

An Aira ask is charged at most once and only when its model call was sent, and a stop from any server, even before the ask is followed, keeps the model from being called. Leaves out a stop after the ask's row is forgotten; a stop note expires after 15 minutes.

## aira-loop

A stopped Aira ask ends its run on the server and stays undoable, and a next ask or Try again never joins or copies the stopped run. Leaves out a stop that never reaches the server, a refused edit, a turn-rate wait and `max_tokens`-capped turns.

Known gaps:

- `closeRuns` in `apps/web/src/aira/aira-tool-call.ts` can swallow a failed `stop_run` and resolve the ask with its run still live.
- `executeTool` in `packages/agent/src/execute-tool.ts` can answer success with a run ID for an Execute whose once a stop already spent, though the stored edit has no run.

## usage

A hold exists exactly while a turn is open, and spend plus hold never passes the weekly allowance.

## oauth

A code works once, a rotated refresh token and its access token work for 60 s more (`rotationGrace`), a reuse after that or of an older token revokes the grant, and a Gemini grant keeps one refresh token. The 60 s trade: a stolen previous refresh token used inside the window is not caught at once, only at the next refresh of either holder. The trade: reuse detection cannot catch a stolen kept refresh token, but revoke, disconnect and account deletion still end it. With no forward secret set, `apps/api/src/platform/forward-secret.ts` trusts visitor headers from anyone.

## layer-removal

Run `pnpm check:specs layer-removal`.

The hourly removal of deleted layers older than 7 days never leaves an undo bringing back a frame without the layers inside it, even when it runs between the undo's read and its write or the device clock is wrong.

- `NeverHollow`: no layer shows without its row, and a stored frame keeps the rows of the layers inside it.
- `OnlyOldUndoIsRefused`: an undo refused for a missing row is the undo of a step older than 7 days.

Leaves out: an edit that names a layer without writing it, connector ends, redo, and agent runs (doom-runs holds their 7-day refusal).

## deck-wake

Run `pnpm check:specs deck-wake`.

A tab's held catch-up never stays parked behind an edit that already landed, whether the edit lands while the catch-up reads or while the listener's connection is down.

- `NoParkedBehind`: once the listener is trusted and no notification is on its way, a catch-up parked behind the deck's rev was woken.

Registering the waiter after the read (before b8591c656) or trusting a new connection without waking every waiter (before ded7d7391) breaks it. Leaves out the screenshot lease, a tab that leaves, and the aira topic (stop). No replay: `apps/api/src/listen-wake.test.ts` runs the named schedules against the real listener.
