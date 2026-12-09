# trial

**A task file is code.** `pnpm trial` runs a task file's `setup`, `checks`, `judge`, `teardown` and agent command as you, with your files and your network. Read a task file before you run it.

`pnpm trial` says with numbers whether one version of the agent tools is better for an agent than another. It runs Claude Code headless (`claude -p`) on one task several times under each setup, an arm. It alternates the arms, sets aside runs a model limit killed, and counts turns, tool calls, tokens and errors. Then it checks whether the task was done and tests the difference with exact tests: pass rate first, then the task's one primary metric.

## Quick start

[tasks/three-slides](tasks/three-slides/task.json) gives the agent one tool, the AirDesign MCP server of a local verify stack, and asks for a three-slide deck with a title, a bar chart and its source line. The checks read the deck back over MCP.

```sh
git fetch origin
pnpm trial noise tooling/trial/tasks/three-slides/task.json --arm main --out ~/trials/three-slides-noise
AIRDESIGN_REF=my-branch pnpm trial run tooling/trial/tasks/three-slides/task.json --arms main,change --out ~/trials/my-branch
pnpm trial show ~/trials/my-branch
```

`noise` runs one arm against itself and shows its spread. Run it on main first, because that spread decides how many runs a comparison needs. `--dry-run` prints the order and writes nothing. `--json` answers in JSON, an error as one `{"error": "..."}` document. `pnpm trial --help` lists every option.

Before any setup, each arm's agent answers one short request in its own environment; if it does not, from a usage limit or a bad sign-in, the trial stops and sets nothing up. A usage limit during the trial stops it at once, never retried; a short rate limit is retried.

Exit 0 means done. 1 means something to act on: runs missing, a trial stopped by a limit, or an arm that differs from itself. 2 means a usage or setup error.

## How many runs

A verdict needs 5 finished runs per arm; below that trial prints numbers and no verdict. At 5 runs per arm it finds only large changes. Plan 10 runs per arm to find a 25% change when the noise trial's spread (standard deviation over mean) is about 0.2, and 20 or more at 0.4. "No difference shown" never proves two arms the same.

## Where a trial lives

Give `--out` a folder outside every repository, such as `~/trials/<name>`. trial refuses a folder under `/tmp`, `/var/tmp` or `/dev/shm`, because a reboot wipes it, and a folder under a `CLAUDE.md`, `CLAUDE.local.md` or `.claude` folder other than your home's, so no instructions above a run can reach its agent. The same `--out` again finishes a stopped trial and never runs a finished run twice.

The three-slide task makes one detached worktree per arm in `<out>/checkouts/<arm>` from the commit its ref names when the arm first runs, and installs and builds it under the machine queue. `plan.json` pins each arm to the commit its first run was built from, and a resume rebuilds at that commit even if the ref moved. `show` refuses an arm whose runs ran on different commits. Each run starts that checkout's verify stack, signs a fresh person in, and its teardown stops the stack and deletes the session cookie, on Ctrl-C too. After a hard kill, the next trial start stops that stack and the next run deletes its cookie. `pnpm sweep` lists those checkouts once every run of their trial finished, or its folder holds a file named `abandoned`, and they sat three hours untouched. `pnpm sweep --apply` removes them.

## What the agent gets

Claude Code reads only what the arm's setup put in the run's folder: its `CLAUDE.md`, the rules and local settings in its `.claude` folder, and its `.mcp.json`. It reads none of your own `.claude` folder, loads no claude.ai connectors, and skips the skills in the run's own `.claude` folder.

Each run gets a fresh private home under the system temp folder. It holds a copy of your Claude login only while the agent runs, and nothing else of yours. The agent's environment holds only the path, locale and terminal variables, the `TRIAL_*` variables, the arm's `env` and what `agent.pass` names. The task's own commands get your full environment.

**A fresh home is not a sandbox.** The agent runs as your user. With the tools its task allows, it can reach any file you can by its full path, the network, local servers and its run's copy of your login. `"permissions": "skip"` removes every check. Run a task you did not write, or one with `Bash`, inside a container or as a throwaway user.

## Writing a task

Copy the three-slide task. `pnpm trial run <task> --arms <a>,<b> --dry-run` names any field that is wrong and what it takes. Every command gets `TRIAL_TASK_DIR`, `TRIAL_WORKSPACE`, `TRIAL_ARM`, `TRIAL_SLOT`, `TRIAL_INDEX`, `TRIAL_ATTEMPT` and `TRIAL_HEAD_FILE`. A setup that builds from a commit writes that commit to `TRIAL_HEAD_FILE`. Once an arm is pinned, its setup also gets `TRIAL_COMMIT` and must build that commit. A run passes when the agent exits 0 and every check exits 0.
