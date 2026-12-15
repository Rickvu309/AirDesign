# A detached job outlives the tool call, and a wait returns before that call is cut off

`pnpm detach` starts a session. `pnpm detach --wait` prints only the log lines added since the previous wait on that run, then one line: how long the job has been running, what it is waiting on, and the next step (`tooling/worktrees/detach.test.mjs`).

The wait returns after 8 minutes. Claude Code ends a foreground command at 10 minutes and reports that it timed out. T3 stops blocking a command when the call's block time ends. Eight minutes returns the output while the call is still alive. The job keeps running. Run `pnpm detach --wait` again.

`waitDetached` returns 75 while the job runs, the job's own code when it has ended, and 1 when there is no run or the run died. `pnpm detach --wait` exits 0 while the job runs, so pnpm does not print `[ELIFECYCLE] Command failed with exit code 75.` for a job that is still going. That line means a real non-zero exit. A script that branches on the code runs `node tooling/worktrees/detach.mjs --wait`, which exits 75 while the job runs. When the job has ended, both exit with the job's code, including 75. The last line tells them apart: `waiting … Next: pnpm detach --wait` means the job is still running, and `detached run of … ended: exit N` means it finished.
