# Checks on agents, overlapping agent calls, Aira stop, the Aira loop, usage, OAuth, layer removal, history trim and deck wakes

## agents

The server names the agent from its credential, a run holds and stops only its own agent's writes, and an agent never silently overwrites a person's text it did not read, and a run's write is refused when another run wrote the same property after that run started. On a Doom deck the run is the agent's turn, and one agent may hold several running runs, the way subagents that share one grant each start their own: a start stops no run, a refused call leaves every run where it was, and only a stop ends a run, the agent's own stop or the idle sweep (`endIdleRuns`), ending that run alone. Leaves out a person's undo, which ends the run it undoes (run-undo-rework), `get_app_state`, structural intents, and runs that write different layers (`packages/agent/src/other-runs.test.ts`). The replay drives the agent tools over an in-memory host: `apps/api/src/agents.test.ts` holds the server naming the agent and hosting its runs (`caller`, `mcpRoute`, `agentHost`), `apps/api/src/account/admit.test.ts` its call limits, and `apps/api/src/agent-reads.test.ts` the agent's reads on Postgres (`lastAgentRead`, `rememberAgentRead`, `writersAt`) with `agentHost`'s edit refusals and run lookup.

## run-race

Two agent calls that overlap never replace each other's change unseen: the write that saves second is refused when its property moved since the call opened the deck, and calls that write different properties both land. Leaves out layers that only follow a deck variable or a saved block, which `packages/agent/src/run-overwrite.test.ts` holds, and links between layers and blocks. The replay holds real `execute` calls right before they save.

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

## history-trim

Run `pnpm check:specs history-trim`.

Trimming a deck's edit history older than 7 days never takes a row a catch-up, a run undo or redo, or a run's start positions still read, even when the trim rides a save, stops between calls or the server's clock goes back.

- `NothingReachableTrimmed`: no read reads a trimmed row where it needs a whole one.
- `TrimsOnlyOld`: a trim takes only edits the clock calls older than 7 days.
- `SameRefusal`: while the clock has not gone back below the trim, a run undo is refused exactly when today's 7-day rule refuses it.

Dropping the rule that a trimmed row makes its run too old, or trimming past the clock, breaks it. Leaves out which writes an undo puts back (doom-runs, run-redo) and the deleted-layer removal (layer-removal). The replay is `apps/api/src/testing/history-trim-replay.test.ts`.

## deck-wake

Run `pnpm check:specs deck-wake`.

A tab's held catch-up never stays parked behind an edit that already landed, whether the edit lands while the catch-up reads or while the listener's connection is down.

- `NoParkedBehind`: once the listener is trusted and no notification is on its way, a catch-up parked behind the deck's rev was woken.

Registering the waiter after the read (before b8591c656) or trusting a new connection without waking every waiter (before 928c337cd) breaks it. Leaves out the screenshot lease, a tab that leaves, and the aira topic (stop). No replay: `apps/api/src/listen-wake.test.ts` runs the named schedules against the real listener.
