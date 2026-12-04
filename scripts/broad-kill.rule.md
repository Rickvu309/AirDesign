# No script, doc or helper kills processes by name, so one agent's cleanup never kills another agent's test run

`scripts/broad-kill.mjs` fails `pnpm check` on a by-name kill or a process search piped into a kill. `scripts/broad-kill.test.mjs` holds this
