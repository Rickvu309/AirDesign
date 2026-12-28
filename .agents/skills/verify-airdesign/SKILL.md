---
name: verify-airdesign
description: "Prove an AirDesign change is right before you hand it over. Drive the real app, attack bad timing, and check the TLA+ rules and replays, the PDF, the design and the editor's speed. Use for any change a person sees or the API answers, and when a change touches edit order, undo, saving or the save status, offline replay, two tabs, agent turns and runs, slides and elements, usage, OAuth or deck ownership, or when a spec or replay fails."
---

# Verify AirDesign

Name what would prove your work wrong, run that, and fix what you find. Every check ends in passed, failed or open, with the file that shows it.

Run from the repo root. `$V` alone prints every command and flag.

```sh
V=.agents/skills/verify-airdesign/bin/verify-airdesign.mjs
```

## Run the app

`$V launch` starts web, api and a PostgreSQL 18 cluster, and prints the run id. If `postgres` and `initdb` are not found, set `AIRDESIGN_POSTGRES_BIN` to their folder. On a cloud machine, run `bash tooling/cloud/cloud-setup.sh` once, then start every shell with `. ~/.airdesign-env`. Gate each drive on doctor: `$V doctor <run> >/dev/null && $V journey <run> <name>`. Launch again after you change code.

Other agents share the machine. Run one journey at a time, never beside your own `pnpm check`. Quote the load each result prints: "passed at load 42 on 48 cores".

## Works

Read `features/README.md` before driving. It maps each user feature to its journeys and steps.

To prove what no journey covers, drive it with short steps before you write a script. Here an agent adds words, a person deletes them and takes the delete back, and the drive ends in a picture:

```sh
$V drive <run> "new deck" "agent insert({ parent: get().slides[0], kind: \"text\", text: \"Churn fell\" })" "select Churn fell" "press Delete" "see no Churn fell" "press Mod+z" "see Churn fell" "shot canvas"
```

Mod+z takes back only a person's own edits. An agent's run is taken back by that agent's `airdesign_undo_run`, which no step calls; write a journey for it.

Each step is a few words; `$V drive --help` lists them. `new deck style consulting format standard` makes the deck through the agent's `createDeck`, because New on Home makes only a blank wide one. `new page portrait` makes a blank page. A name matches in full: `see Slide 2` does not match a button named `Slide 2 of 2`, and the failure names it. It prints each picture's path; `--json` gives every step's result, `--steps <file>` reads one step per line, `--timeout <ms>` sets each step's wait (5000) and opening a deck (30000 unless given). A failed step names what it looked for, the closest controls on the page, and a picture, and exits 1; a setup error exits 2. Steps sign in as one proof account per run, so `open last` picks up the deck the previous drive left: look at a picture, then drive the next steps. `agent` runs `airdesign_execute` as a connected agent and waits until the open editor shows the run, and `{result}` passes the id it gave to the next step. Leave out the run and add `--base <ref>` (or `--before-run`, `--after-run`) to drive the same steps on the base and on this change and get paired pictures.

When the steps cannot say it (held or failed replies, two tabs, offline, files, downloads), write a file that exports `default async function drive(kit)`, and run it by its path. The kit gives you these:

- `page`, `context`: fresh Chromium at 1470x923, scale 2, reduced motion, `baseURL` at the run.
- `signIn(email?)`: real email-code sign-in. Returns `{ email, cookie }`.
- `post(route, body, cookie, headers)`: POST a catalog route and save both bodies.
- `deckRoutes`, `doomRoutes`, `signInRoutes`, `accountRoutes`, `oauthRoutes`, `airaRoutes`, `mcpRoutes`, `fontRoutes`: the catalog tables. Take API paths from these, never by hand.
- `holdReply(route, { afterServer, forMs, search }?)`: hold matching requests, or their answers, until `release()`.
- `dropReply(route)`: drop the first answer and block retries until `restore()`.
- `failReply(route, { status, json }?)`: fail the connection or answer that status until `restore()`.
- `aira(scripts)`: recorded streams for the next Aira calls (`features/aira-turn.md`).
- `mail(to)`, `mailParts(to)`: the last mail to that address, and its `code` and `link`.
- `origin`: the run's app origin, for a plain `fetch`.
- `siteOrigin`: the site's origin. The app's own origin serves the sign-in pages too, as a self-host does.
- `countryHeader`: the visitor-country header name.
- `capture(label, { of, clip }?)`: a screenshot and an ARIA snapshot; `of` is a locator to shoot, `clip` a page region.
- `note(line)`: a line in `proof.md`.
- `expect`: Playwright's, for a scratch journey outside the repo.
- `repo`: the checkout root.

Stable handles: `[data-editor-ready="<deck>"]` (deck painted), `[data-slide-box]` (canvas), `[data-node="<id>"]` (thumbnails carry it too, so scope it to `[data-slide-box]`), `[data-slide-entry="<n>"]`, `[data-slide-thumb]`, `[data-selection-outline]`, `[data-selection-frame]`, `[data-grip]`, `[data-hover-outline]`, `[data-text-editor]`, `[data-editor-panel]`, `[data-step-mark]`. `look/doom-deck.mjs` and `look/doom-canvas.mjs` open a Doom deck with given layers and find a layer's centre.

Proof standards:

- Drive the user's path, such as **New**, then **Deck**, on Home. Never call internal setters or test-only routes.
- Capture the action and the result, not only the last screen.
- Prove side effects through a second view. After a UI action, read the server copy with `doomRoutes.open` or `deckRoutes.list`. A UI that looks right while the server disagrees is a failure.
- Claim nothing a stand-in fakes. `bin/serve.mjs` fakes mail, the original store, the visitor-country header, image fetches from `images.verify.test`; the kit fakes production pages. `bin/scripted-aira.mjs` plays Aira's model unless `launch --model-key-env` gives the real one. The stack sends no forward secret, so the API's forward-secret check is not exercised. Cutting out and erasing answer "not available" unless the photo service runs and `launch` has its `PHOTO_URL` and `PHOTO_SECRET`.
- Put the run id, the journey and the evidence path in your PR or review comment.

## Holds

Attack the moment your change could break: a lost or late answer, a reload at the wrong step, a second tab. For a rule about order (saves, undo, runs, tabs, the save status), check its TLA+ model and replay with [rules/README.md](rules/README.md).

A change to edit order, undo, saving, heal, two tabs or offline replay runs `pnpm prove --set EDITS` before hand-in and pastes its table. It runs the attacks reviewers used to build by hand, each against the merge base's code:

- Pairings: every scenario in `bin/edit-scenarios.mjs` with two tabs and the server in every pairing of main and head, a reload into the other code, a rollback and a deploy. Add your change's own case as one entry there, with `expect` when its end state has a rule.
- Size: the same scenarios at 1,000 and 4,950 layers, each request beside main's. When the growth is the change itself, say so in a commit message: `Grows on purpose: <scenario>: <why>`.
- Seeds: storm's fixed seeds and a hunt on both. A clean default hunt is weak evidence; `pnpm prove --seeds --minutes 10` hunts longer, `--from <seed>` hunts from a seed.
- Guards: each test, storm rule and model replay you add must fail on the base.

A failure prints its scenario, pairing and steps, and `next:` reruns it alone with `--only <box> --scenario '<name>'`. `--head <commit>` proves a commit without checking it out. A model's own actions are not judged: plant a fault in the model to show it bites.

A change that adds or redraws a block runs `pnpm prove --block <name>` before hand-in and pastes its table: Input, Sizes, Styles, Hard data, Old decks, Bound and Views, each pass, fail with the input that failed, or could not run. A failing box prints `next:`, which reruns that box alone with `--only "<box>"`. `--set BLOCK` proves every block the diff reaches, and a change to a shared taste file (a part, a family, the variables) reaches every block, so for a change to one block run `--block <name>` on that block and on each block that uses the part you changed; keep `--block all` for a change to shared parts. It prints each block as it finishes; when it is stopped on a clean tree, the same command does the rest. Before you fix a fail, run that block on main: the fail may be main's own.

## Looks

For every change a person sees, run `pnpm prove --views <block, kit piece or script file>`: it draws the thing in every view and export on main and on this change and writes one sheet and a table. Add `--format a4,story` or `--format all` to draw it on Air Page files of those sizes, where a view of the wrong shape or a PDF page off its paper fails. Run `pnpm prove --agents` when an agent's answers may change: it compares the answers to a fixed set of calls, with the token and guide budgets. `pnpm prove --set VISIBLE --views <what>` runs both with the drawings and design states. Run `pnpm prove --same` when a change should leave a deck as it was, or to list every word it changed: it makes one deck on main and on this change, walks the same screens, and names each differing line, picture, saved property and export part, with exit 1 when anything differs. Then run `look` on each touched state before and after, and `compare` where a design screen exists. Read `annotated.png`, `compare.png` and the crops, and write two or three sentences as a designer: what draws the eye, what looks off, how it differs from the design. Put them in the PR body with images as [show-airdesign's annotate.md](../show-airdesign/annotate.md) says.

Fix or explain every finding: an intended one goes in `look/allow.json` with its reason, a fault you leave gets a `test.fail` in `tests/browser/design-states.spec.ts`. Zero findings is not a sign-off, because detectors cannot judge taste, hierarchy or a flow ([look/README.md](look/README.md)). For feedback about scale, alignment, names or borders, follow [the design review](look/design-review.md).

## Fast

A PR that touches the editor's gestures pastes the `$V bench` table in its proof. `doom-type-40` and `doom-add-slide-40` time the next frame because Event Timing drops events under 16 ms. A change to paint, styles or per-frame work also runs `--cases doom-drag-full,doom-hover-full`, which time each pointer move on a 45-slide deck of 4,500 layers, near the slide and layer caps.

## Pick the proof

`pnpm gate` and `ci` run the test suites, so never run `pnpm prove` just for unit tests. When a change touches UI, a state machine or a browser spec, run `pnpm prove` before `pnpm land` (narrow it with `--only browser-tests,journeys,look`) and quote its `proof.md`. It also runs the journeys and design states you did not edit when a helper or copy file they read changed. A failure that passes alone has found a race: force the gap and fix it.

When a unit names a verification set, run it: `pnpm prove --set MOVE --packs <packs>`, `pnpm prove --set STORE --red-test <file>::<test name>` or `pnpm prove --set EDITS`, with `--live` for the journey box. `pnpm prove --list` says which set a kind of change needs and shows every box and its command. The MOVE Shape box passes a file outside `--packs` only when it is on `packwerk.yml`'s `cited` list and its every change is a path the diff renamed (`prove-touches.mjs`), so never widen `--packs` to pass it. When the reached tests would not finish here in 240 s, the Tests box reads the required CI checks of this exact HEAD instead, so push first and wait with `pnpm where --wait`; `--local` runs them here under the cap. Only PASS means every box ran and passed; quote the table.

## Stop

Run `$V stop <run>` after every run, passed or failed, including a failed launch.
