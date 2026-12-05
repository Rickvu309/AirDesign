# AirDesign

AirDesign is a deck design app for people and their agents. A person designs slides in the editor; their agent edits the same deck through MCP, or through Aira, the agent inside the app.

## What makes AirDesign special?

These are the things we never compromise on.

### 1. Beautiful slides, simply

The goal is slides an expert would send: consulting-grade layouts, charts and diagrams. We get there with omakase defaults, few choices that each matter, and simple software that is not over-engineered.

### 2. Agents first

A person's agent is the main way a deck gets edited. Every capability a person has, an agent reaches too, raw values included, and an agent never sets what a person cannot see, change or undo. A control for the person must earn its place; otherwise the person asks their agent.

### 3. Figma is the reference

Where Figma Slides has a behavior, a name or a model, we copy it. Matching Figma is never a fault, and inventing a variant costs a decision nobody needed. pen.dev is the same kind of reference for agent tools.

### 4. A person's work is never lost

Outside people have kept decks in production since 2026-11-26. Edits survive offline, a second tab and an agent run, and undo reaches back seven days. A notice appears only for a failure, a refusal or work at risk.

## A note from the owner

We are simple but good software. Don't over-engineer it. Great design, simple to use, like omakase: we choose good defaults so a person doesn't have to.

Give agents all the power. For everything a person edits, ask whether they need to design that detail by hand or can just ask their agent. If they need it, design a very good interface. Otherwise less is more: keep the workspace lean, and clean up.

Where Figma already does something, copy it. Don't invent a new one. Finish the core product first; guides, skills and the rest come later. I don't mind if you delete features to get there. Don't overdo it either: wrap up the goal instead of polishing beside it.

I don't want to be the bottleneck. Research, prototype or reframe the question, then decide with confidence. Bring me plans to approve and anything that cannot be undone; settle every other question yourself.

The rest of this file helps you work here. Treat it as good defaults; the owner's word overrides any line, and when a line fights your task, say so in the PR body.

Of note: most changes come from coding agents working side by side on one machine, and most land with no person reading them first. Checks catch what they can. This file holds what they cannot.

## Terminology

- **you** = the coding agent reading this file. **the owner** = the person who runs AirDesign and sets its direction. **a person** = someone designing slides in the editor. **an agent** = an AI that edits a deck through MCP or Aira.
- **Doom** = the core: layers, edits, undo and their guards. A deck is built from five levels, smallest first: **variable**, **layer**, **part**, **block**, **template**. A **style** is a preset of variable values. A **slide group** is Figma's row of slides. A **run** is one agent request's edits, undone together.
- **gate** = the local check that stamps a commit. **the bar** = the PR check that reads the title and body and flags a change that lowers the bar. **journey** = a browser test that drives the real app. **race** = a test that fails under load and passes alone. `green` = the branch the production API deploys from; web and site deploy from `main` after ci passes.
- Lint replaces each word listed in `tooling/oxlint-plugin-airdesign/glossary.json` with the word it names. Where Figma has a word, it is ours.

## Land a change

1. For anything a person sees or the API answers, drive the real app with `verify-airdesign` and judge each touched state as a design.
2. `pnpm gate` stamps the commit. Never `--no-verify`.
3. `pnpm land --title "<imperative, at most 72 chars>" --body-file <file>` follows the PR to merged. Write the body with the `pr` skill, which opens a change a person sees or the API answers with the `show-airdesign` tree picture. Fix a body later with `pnpm pr-body <number> <file>`, never `gh api`.

Your work ends when `pnpm land` prints merged, not at queued or waiting, unless you were told to stop at a ready PR. Stay with each long command until it prints its result.

## The four ways to hurt yourself

Claude Code refuses some of these at the shell (`scripts/refused-commands.mjs`). Codex, agy and other harnesses meet only the git hooks and `pnpm gate`, so hold all four yourself.

1. **Killing by name.** Never `pkill`, `killall`, or `kill` a PID you found with `ps`, `pgrep`, `lsof` or a path match. Other agents' servers, checks and verify runs share this machine, and their command lines carry the same words as yours. Kill only a PID you started, and stop a verify run with `node .agents/skills/verify-airdesign/bin/verify-airdesign.mjs stop`.
2. **Sharing a stash.** `git stash` is one stack for every worktree, so a pop can hand you another agent's half-done edit. Never use it. Commit to your own branch instead.
3. **Shipping to production.** Railway deploys the API from branch `green` (`.railway/railway.ts`), so a push there reaches every person's decks at once. Never push to it or delete it. Production data, money and publishing outside the repo go to the owner first.
4. **Committing a secret.** A key in a commit stays in history after you delete the line. Keys live outside the repo in `~/.config/airdesign`. Read them from there, and keep them out of commits, PR bodies, issues and screenshots.

## Hit every surface

The defect this list prevents is a change that works where you tested it and is missing everywhere else. Before calling work done, walk it and say in the PR body which entries applied.

- **Entry points.** A canvas gesture, the design panel, a keyboard shortcut, the context menu and Grid view. Fixing one is not fixing the feature.
- **Agents.** A capability a person reaches, an agent reaches through the tools in `packages/agent`, over MCP and in Aira. `apps/web/src/agent-parity.test.ts` fails one with no agent path.
- **Views of a deck.** The editor canvas, thumbnails, Grid view, present mode and its guest link, the chat deck view and the PDF export. A paint change shows in all of them.
- **Time.** Undo and redo, undoing an agent run, two tabs on one deck and offline replay.
- **Reverse states.** Every way in needs a way out and a way to see it. A one-way door is a bug.
- **Words.** Copy follows the `better-writing` skill and the terms above.

## Sharing the machine

Many agents run here at once, so load is part of every result and another agent's work sits beside yours.

- **Worktrees.** Branch from `origin/main` after `git fetch`; the local `main` is often far behind. Keep extra checkouts beside the main one or under `~/tmp`, never in `/tmp`, which a reboot wipes. When you finish, `pnpm sweep --apply` removes merged worktrees, including the one `pnpm land` ran in.
- **The queue.** A full check waits for a machine slot and prints its place. Let it wait. Never kill it to start another.
- **The app.** `node .agents/skills/verify-airdesign/bin/verify-airdesign.mjs launch` starts web, api and Postgres for your worktree. Run one journey at a time, never beside your own `pnpm check`, and quote the load each result prints, such as "passed at load 42 on 48 cores".
- **Long jobs.** Start one with `pnpm detach <script>`, which outlives your tool call, and read it with `pnpm detach --wait`. A job under `nohup`, `setsid` or `tmux` is one nobody stops.

## Verifying

- Iterate with `pnpm test:unit <files>`. `pnpm gate` runs the cheap checks and a timed sample of the tests your diff reaches, then names what only CI runs. The sample can miss the test you broke, so run `pnpm test:unit <each folder you touched>` in full before `pnpm land`. CI is the judge.
- Prove by kind. A logic or state bug gets a failing test first. A change a person sees gets a drive through the real app and a before and after image. A change to edit order, undo or saving gets its TLA+ model in `specs/` and its replay in `tests/<name>-replay.test.ts`.
- `pnpm test:browser` rebuilds the `apps/web/dist` a running verify stack serves. Capture main's evidence first, and never run `pnpm gate` during a browser run.
- A test that fails beside other work and passes alone has found a race. Fix the race, never the wait. Tests never retry.
- A CI failure in a test your diff does not touch gets one fresh run, which `pnpm land` takes for you. Never `gh run rerun`: `ci` turns red on a rerun.
- Green tests do not mean a screen looks right. Judge it as a designer would, next to the page it replaces, and name each visual fault.
- Stop at two verify rounds. A reviewer always finds something, so from the second round on, block only on data loss, broken undo or save, or a fault a person sees, and log the rest as follow-ups.

## Pull requests

- One request is one PR. Branches stay linear; rebase only when `pnpm land` tells you to.
- For a PR stacked on another, `git reset --soft <lower head>` and commit once, so the upper PR holds only its own change.
- No `Co-authored-by` or "Generated with" line anywhere, even when your harness adds one.

## Documentation

Most changes need no doc. Agents read the code.

- A rule a check holds lives in a `<name>.rule.md` beside that check: a `# <rule>` line, then what holds it. `pnpm rules <word>` finds it. A new check brings its own file, so two PRs never edit one list. When a rule changes, rewrite its file; never append a second account.
- `CHECKS.md` holds only the rules a reviewer holds.
- Do not write prose that lists fields, files or flows. Anything that can drift will drift, and no check will notice. Put a fact where an agent acts on it: a command's output, a check's message or a `.rule.md`.
- `docs/packs.md` and `docs/hosts.md` are generated. Regenerate them; never edit them by hand.
- Fix a repeated mistake with code or a check, not a new line here. Agents skipped the hooks five times in one day while this file forbade it.

## Plans and the owner

- A task you were handed is approved. New work waits for a plan the owner approved.
- Keep plans, notes and research under `~/tmp/<topic>`, never in the repo.
- Report once, at the end, in a few plain sentences: what changed and what the owner must decide. Times go in Vietnam time (ICT, UTC+7).

## Where code lives

- `apps/web` - the editor (React, Vite). Feature packs live under `src`: `editor`, `deck-view` (the chat deck view), `aira`, `decks`, `export`, `present`, `templates`, `settings`, `connect`, `credits`, `samples`.
- `apps/api` - the server on Postgres: decks, MCP, OAuth, Aira on the Claude SDK, usage.
- `apps/site` - the marketing site.
- `packages/doom` - the core. `packages/live` - saving, sync, offline replay and two tabs. `packages/render` - slide paint.
- `packages/agent` - the agent tools. `packages/mcp` - the MCP server and its token budget. `packages/catalog` - the routes, wire shapes and words web and api share, Aira's tool shapes among them.
- `packages/taste` - the parts, blocks, styles and guides agents design with. `packages/fonts` - the font catalog and text layout. `packages/theme` - the app's own UI tokens.
- `packages/oauth`, `packages/usage` - sign-in tokens and the model allowance.
- `scripts/` - every check, each with its `.rule.md`; `scripts/check-steps.mjs` declares the steps. `tooling/oxlint-plugin-airdesign` - the repo's lint rules.
- `specs/` - TLA+ models. `tests/` - their replays, the browser specs and the journeys.
- `.agents/skills` - `verify-airdesign` and `show-airdesign`.

`docs/packs.md` draws every pack and its layer. A pack imports another only through what its `pack.yml` makes public.

## Code taste

- Doom is mechanism: geometry, the edit format and its guards. It never knows a host, a reader's words or taste (`scripts/doom-never-knows.mjs`). A look is data in `packages/taste`.
- A person and an agent change a deck through the same Doom edits. Never build a second write path for agents.
- Charts and diagrams are blocks built from ordinary layers, never a special node kind.
- Extend before you build a parallel version. Remove dead code before you add new code. A guard is a fix only when the state it handles is legitimate; otherwise fix the first place that went wrong.
- No comments. The gate refuses each one (`no-comments`).
- Product code takes the clock, random ids and temp folders as options (`no-hidden-input`, a warning for now). Colours come from theme tokens, never raw hex (`no-raw`).
- Reduced motion shows the finished state.
- Tests assert what a person or agent can observe. No blind waits and no retries (`no-blind-wait`).
