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

## Replay before you pay

`pnpm trial replay [folder] [--pr <number> | --base <ref> --head <ref>]` replays the AirDesign calls of saved transcripts on two commits, with no model call and no connection past loopback, and says what moved: calls newly refused or accepted, answers whose words changed and by how many tokens, findings gained and lost, and slides whose drawing changed, with a sheet of base and head. Its verdict is `same` only when every transcript replayed to its end on both sides; otherwise `changed: look`, `cannot be replayed past call N: needs a paid run`, or how many transcripts it could not compare. `--pr` measures a pull request from the commit before its first commit, never its merge commit's parent. With no folder it replays the fixed sample in `replay-sample`, which holds only tool calls; give it a trial folder such as `~/trials/<name>` to replay that trial's transcripts. It never says a change is better: it shows what the same calls now do, not what a model would now choose.

## How many runs

A verdict needs 5 finished runs per arm; below that trial prints numbers and no verdict. At 5 runs per arm it finds only large changes. Plan 10 runs per arm to find a 25% change when the noise trial's spread (standard deviation over mean) is about 0.2, and 20 or more at 0.4. "No difference shown" never proves two arms the same.

## Where a trial lives

Give `--out` a folder outside every repository, such as `~/trials/<name>`. trial refuses a folder under `/tmp`, `/var/tmp` or `/dev/shm`, because a reboot wipes it, and a folder under a `CLAUDE.md`, `CLAUDE.local.md` or `.claude` folder other than your home's, so no instructions above a run can reach its agent. The same `--out` again finishes a stopped trial and never runs a finished run twice.

The three-slide task makes one detached worktree per arm in `<out>/checkouts/<arm>` from the commit its ref names when the arm first runs, and installs and builds it under the machine queue. `plan.json` pins each arm to the commit its first run was built from, and a resume rebuilds at that commit even if the ref moved. `show` refuses an arm whose runs ran on different commits. Each run starts that checkout's verify stack, signs a fresh person in and connects the agent over OAuth, as a person's own agent connects, because the server treats a caller with only a session cookie as Aira. Its teardown stops the stack and deletes the cookie and the token, on Ctrl-C too. After a hard kill, the next trial start stops that stack and the next run deletes both. `pnpm sweep` lists those checkouts once every run of their trial finished, or its folder holds a file named `abandoned`, and they sat three hours untouched. `pnpm sweep --apply` removes them.

## What the agent gets

Claude Code reads only what the arm's setup put in the run's folder: its `CLAUDE.md`, the rules and local settings in its `.claude` folder, and its `.mcp.json`. It reads none of your own `.claude` folder, loads no claude.ai connectors, and skips the skills in the run's own `.claude` folder.

Each run gets a fresh private home under the system temp folder. It holds a copy of your Claude login only while the agent runs, and nothing else of yours. The agent's environment holds only the path, locale and terminal variables, the `TRIAL_*` variables, the arm's `env` and what `agent.pass` names. The task's own commands get your full environment.

**A fresh home is not a sandbox.** The agent runs as your user. With the tools its task allows, it can reach any file you can by its full path, the network, local servers and its run's copy of your login. `"permissions": "skip"` removes every check. Run a task you did not write, or one with `Bash`, inside a container or as a throwaway user.

## Writing a task

Copy the three-slide task. `pnpm trial run <task> --arms <a>,<b> --dry-run` names any field that is wrong and what it takes. Every command gets `TRIAL_TASK_DIR`, `TRIAL_WORKSPACE`, `TRIAL_ARM`, `TRIAL_SLOT`, `TRIAL_INDEX`, `TRIAL_ATTEMPT` and `TRIAL_HEAD_FILE`, and a run of a brief gets `TRIAL_BRIEF`. A setup that builds from a commit writes that commit to `TRIAL_HEAD_FILE`. Once an arm is pinned, its setup also gets `TRIAL_COMMIT` and must build that commit. A run passes when the agent exits 0 and every check exits 0.

## Exhibits and judges

[tasks/exhibit](tasks/exhibit/task.json) asks the agent for one slide that lands a claim, as a top strategy firm's graphics team would build it. Each file in `tasks/exhibit/briefs` holds one brief: the claim and the data, as plain text. A task with `"briefs"` runs every arm on every brief, and `--briefs a,b` runs only those. The check reads only the slide list, takes a screenshot and keeps it as `slide.jpg` in the run's folder. Build each brief three times.

```sh
pnpm trial run tooling/trial/tasks/exhibit/task.json --arms main --runs 3 --out ~/trials/exhibit-main
pnpm trial judge ~/trials/exhibit-main --refs <folder> --cap 25 --dry
pnpm trial judge ~/trials/exhibit-main --refs <folder> --cap 25
pnpm trial show ~/trials/exhibit-main
```

`judge` takes either one arm and a folder of reference pictures named `<brief>.png`, or two arms. For each brief and build it writes the pair to a fresh folder, then asks Opus and Sonnet in both orders with which slide the claim lands harder and faster. A pair is decided only when both display orders name the same slide; a split counts for neither side, and only a third judge read in both orders settles it (`judge <folder> --decides <answers.json>`). A brief counts when it wins most of its builds: for references, ours picked or tied; for two arms, the second arm beats the first, and a tie is no win. A build that finished with no picture loses to the other side, and a brief with a build that never finished is left out and named. A change is better when it beats main on at least 20 of 30 briefs.

`--cap` is required. `judge` stops before the next call would pass it, counting every cost in the ledger it keeps in the trial folder. Each call is charged at least its estimate, before it is made, and one judge at a time holds the folder. `--dry` writes the pairs and prints the planned calls and cost, asking no model. The same command again asks only the calls still unanswered.

## Diagrams that explain

Three tasks test diagrams. **Whole decks and standard diagrams can show a gain. The 24 single slides that explain only guard against a fall:** `main` already ties or beats the published diagram on all of them. Run the standard diagrams too when you change how decks explain: a rule that wins there can lose here.

- [tasks/explain-decks](tasks/explain-decks/task.json) asks for a whole deck, from 12 briefs, on the model and effort Aira runs. It judges two arms against each other.
- [tasks/explain](tasks/explain/task.json) asks for one slide with one diagram, from 24 briefs. Half are short asks and half paste in the facts. Each matches a published diagram, kept outside the repository.
- [tasks/standard-diagrams](tasks/standard-diagrams/task.json) asks for one diagram engineers and product people know by name, such as an AWS architecture, a sequence or a story map, from 13 briefs. It judges two arms on whether the diagram is complete, easy to follow and in its standard form.

```sh
AIRDESIGN_REF=my-branch pnpm trial run tooling/trial/tasks/explain-decks/task.json --arms main,change --runs 1 --out ~/trials/<name>
pnpm trial judge ~/trials/<name> --cap 10
node tooling/trial/tasks/explain/bench.ts facts ~/trials/<name> --cap 10
node tooling/trial/tasks/explain/bench.ts report ~/trials/<name>
```

The same four commands work on the other two tasks. To score one arm of `tasks/explain` against the published diagrams, run it alone and judge it with `--refs <folder>`. `facts` asks Opus which exact figures, quotations and sources are neither in the brief nor marked as an example. "Invented" means unsupported, not false. `report` prints the score and those counts by kind (`tech-`, `product-`, `user-`), and for short and detailed briefs.

## Whole decks

[tasks/deck-bench](tasks/deck-bench/task.json) gives the agent each brief of the deck bench in `packages/agent/src/testing/deck-briefs.ts` and scores the finished deck with `benchDeck`, which measures text with the fonts the app serves: physics defects apart from advice, layout variety and type scale, survival of an edit, restyle, resize, undo and export, and fit to the brief. Build the scorer once in the repository you run trial from, because every arm is scored by it:

```sh
pnpm --filter "@airdesign/api..." build
pnpm trial run tooling/trial/tasks/deck-bench/task.json --arms main,change --briefs seed-pitch,board-decision --runs 5 --out ~/trials/<name>
node tooling/trial/tasks/deck-bench/deck.ts report ~/trials/<name>
pnpm trial judge ~/trials/<name> --cap 25
```

The agent runs on `claude-opus-5-5` at medium effort. `--model claude-haiku-5-5` runs every arm on that model instead, at the same effort; give each model its own `--out`.

`report` prints the model requests and tokens in up to the first script that landed an edit, then the bench per arm, all briefs together and then each brief; for one arm it sets its odd runs against its even runs. Each run's `slide.jpg` is a contact sheet of the whole deck, and the task's `pictureQuestion` asks the judges about decks, not exhibits.

Keep reference pictures, their sources and any masking outside the repository. The repository is public, so a brief holds no firm, report or typeface name.

## Pages

[tasks/page-bench](tasks/page-bench/task.json) gives the agent one of ten briefs for a page: an A4 sheet, a poster, or a square, portrait or story post. Setup makes a blank page file in the format the brief's name starts with, because no agent tool makes one yet, and the agent designs in it. A run passes when that is still the person's only file, its size is unchanged, no page is blank and `findings()` is clean; the check's log prints what is left when it is not.

```sh
AIRDESIGN_REF=my-branch pnpm trial run tooling/trial/tasks/page-bench/task.json --arms main,change --runs 3 --out ~/trials/<name>
pnpm trial judge ~/trials/<name> --cap 25
```

Each run keeps its first page as `slide.jpg`, and `pictureQuestion` asks the judges which page a client would rather receive at its real size: in the hand, on a wall or on a phone. Both arms must be commits whose server makes pages.
