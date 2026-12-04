---
name: verify-airdesign
description: "Prove an AirDesign change is right before you hand it over. Drive the real app, attack bad timing, and check the TLA+ rules and replays, the PDF, the design and the editor's speed. Use for any change a person sees or the API answers, and when a change touches edit order, undo, saving or the save status, offline replay, two tabs, agent turns and runs, slides and elements, usage, OAuth or deck ownership, or when a spec or replay fails."
---

# Verify AirDesign

Verify answers one question before you hand work over: is my work right? Name what would prove it wrong, run that, and fix what you find. Every check ends in passed, failed or open, with the file that shows it.

```text
Is my work right?
├─ A. Correct: does it do the right thing?
│   ├─ Works    use it like a person, read what saved
│   ├─ Holds    survives bad timing and any event order     rules/README.md
│   └─ Exports  the PDF keeps its pages, fonts and text
└─ B. Good to use: would a person want it?
    ├─ Looks    the screen matches its design, no faults
    └─ Fast     no slower than main
```

Run commands from the repo root. `$V` alone prints every command and flag.

```sh
V=.agents/skills/verify-airdesign/bin/verify-airdesign.mjs
```

## Run the app

`$V launch` builds and starts a private AirDesign: the built `apps/web` and the real `apps/api` behind one origin, on a new PostgreSQL 18 cluster. When `postgres` and `initdb` are not in `/usr/lib/postgresql/18/bin` or `~/.local/pgsql-18/usr/lib/postgresql/18/bin`, set `AIRDESIGN_POSTGRES_BIN` to the folder that holds them. Keep the `run` it prints, because every other command takes it. Add `--no-build` only when you built this exact checkout already.

`$V doctor <run>` proves the stack is yours, serves the app, and runs this checkout's `HEAD`. Run it whenever anything looks off, and gate each drive on it: `$V doctor <run> >/dev/null && $V journey <run> <name>`. Drive only a run you launched whose doctor passes. Stop and launch again after you change code. Doctor checks only the commit.

Other agents share the machine. Run one journey at a time, never beside your own `pnpm check`, and stop once you have the proof. Quote the load each result prints: "passed at load 42 on 48 cores". A step that fails above the core count and passes alone has found a race. Force the gap and fix it.

The app is `apps/web` at `/`, `/trash` and `/s/<id>`, and `/s` makes a deck. Pages under `/screens/` are static samples. `apps/api` answers on the same origin. Take its paths from the catalog tables, never by hand. Sign-in pages run on a second origin (`features/sign-in.md`). The agent tools answer at `/mcp`, driven by `apps/api/src/mcp.test.ts`.

## A. Correct

### Works

`$V journey <run> <name>` runs `journeys/<name>.mjs`. Read `features/README.md` before driving. It maps each user feature to its journeys and steps. A failed journey leaves `failure.txt` in its evidence folder. For the full suite, CI shards and recorded Aira, see [journey suite](journey-suite.md).

To prove what no journey covers, write a file that exports `default async function drive(kit)`. Ship it in `journeys/` and list it in `tests/journeys/journeys.spec.ts`, or run a scratch file by its path. The kit gives you these:

- `page`, `context`: fresh Chromium at 1470x923, scale 2, reduced motion, `baseURL` at the run.
- `signIn(email?)`: real email-code sign-in that sets the cookies. Returns `{ email, cookie }`.
- `post(route, body, cookie, headers)`: POST a catalog route and save both bodies. Streams land in `json.lines` or `json.events`.
- `deckRoutes`, `doomRoutes`, `signInRoutes`, `accountRoutes`, `oauthRoutes`, `airaRoutes`, `mcpRoutes`, `fontRoutes`: the catalog tables.
- `holdReply(route, { afterServer, forMs, search }?)`: hold matching requests, or their answers, until `release()`.
- `dropReply(route)`: drop the first answer, resolve `dropped`, and block retries until `restore()`.
- `failReply(route, { status, json }?)`: fail the connection or answer that status until `restore()`.
- `aira(scripts)`: recorded streams for the next Aira calls (`features/aira-turn.md`).
- `mail(to)`, `mailParts(to)`: the last mail to that address, and its `code` and `link`.
- `origin`: the run's app origin, for a plain `fetch`.
- `siteOrigin`, `useSite()`: the site's origin, and the call that sends the sign-in redirect there.
- `countryHeader`: the visitor-country header name.
- `capture(label)`: a screenshot and an ARIA snapshot.
- `note(line)`: a line in `proof.md`.
- `expect`: Playwright's, for a scratch journey outside the repo.
- `repo`: the checkout root, for fixtures and `packages/doom/dist/index.js`.

Stable handles: `[data-editor-ready="<deck>"]` (deck painted), `[data-slide-box]` (canvas), `[data-node="<id>"]` (thumbnails carry it too, so scope it to `[data-slide-box]`), `[data-slide-entry="<n>"]`, `[data-slide-thumb]`, `[data-selection-outline]` (a selected layer), `[data-selection-frame]` (the frame around a selection), `[data-grip]`, `[data-hover-outline]`, `[data-text-editor]`, `[data-editor-panel]`, `[data-step-mark]`, and roles such as `button "New deck"`. `look/doom-deck.mjs` and `look/doom-canvas.mjs` open a Doom deck with given layers and find a layer's centre.

Without a browser, `$V sign-in <run>` prints a cookie and `$V api <run> <key>` posts a `deckRoutes` entry. Evidence lands in `~/tmp/verify-airdesign/<run>/` and survives `stop`.

Proof standards:

- Drive the user's path, such as **New deck** on Home. Never call internal setters or test-only routes.
- Capture the action and the result, not only the last screen.
- Prove side effects through a second view. After a UI action, read the server copy with `doomRoutes.open` or `deckRoutes.list`. A UI that looks right while the server disagrees is a failure.
- Claim nothing a stand-in fakes ([stand-ins.md](stand-ins.md)).
- Put the run id, the journey and the evidence path in your PR or review comment.

### Holds

Attack the moment your change could break: a lost or late answer, a reload at the wrong step, a second tab. Use `holdReply`, `dropReply` and `failReply`. For a rule about order (saves, undo, runs, tabs, the save status), check its TLA+ model and replay with [rules/README.md](rules/README.md).

### Exports

Run `pnpm check:pdf` to export the sample deck through the editor and check it with Poppler (`scripts/pdf-check.rule.md`).

## B. Good to use

### Looks

For every change a person sees:

1. List the states your change touches with `$V states`. Run `$V look <run> <state>` on each, before and after your change. For a page no state covers, pass its path.
2. When the state has a design screen under `/screens/`, run `$V compare <run> <state>` to put it beside that screen.
3. Read `annotated.png`, `compare.png` when you ran compare, and the crops. Write two or three sentences as a designer: what draws the eye, what looks off, how it differs from the design.
4. Fix or explain every finding. An intended finding gets an entry with its reason in `look/allow.json`. A fault you leave gets a `test.fail` in `tests/browser/design-states.spec.ts`. A new reachable state gets one file under `look/states/`.
5. Put your sentences and finding counts in the PR body, with images as [show-airdesign's annotate.md](../show-airdesign/annotate.md) says.

`$V sheet <run>` puts every state on one contact sheet. Zero findings is not a sign-off, because detectors cannot judge taste, hierarchy or a flow (`look/README.md`). For feedback about scale, alignment, names or borders, follow [the design review](look/design-review.md).

### Fast

`$V bench` times the editor on a 40-slide deck, on the merge base and this checkout, and says `slower` only when the gap beats both spreads and 5 %. A PR that touches the editor's gestures puts its table under the body's `**Proof:**` line, or in the tree's details block. See [bench.md](bench.md).

## Pick the proof

`pnpm gate` and `ci` run the test suites; do not run `pnpm prove` just to run unit tests. When a change touches UI, state machines, or browser specs that need local visual or repeated-spec proof before `pnpm land`, run `pnpm prove` (or narrow it with `--only look,model-check,browser-tests`), which keeps `unit-tests` within `pnpm gate`'s 15-second budget and leaves the full unit suite to `ci`. `--plan` prints the plan and runs nothing. [prove-and-suites.md](prove-and-suites.md) has the rules and `$V suites`.

## Stop

Run `$V stop <run>` after every run, passed or failed, including a failed launch, whose log path names the run. Never kill a process you did not start, and never by name. `stop` is the cleanup, and it touches only this worktree's runs.

To show a result to a person, use `show-airdesign`.
