# storm

`pnpm storm` runs AirDesign's real edit code, two people and an agent editing one deck, across reloads, crashes, offline and back, with undo, under thousands of seeded orderings and failures. They place blocks, change their data, switch the deck's style and edit layers inside them. It checks that no edit is lost and replays any failure exactly. `operations` in `tests/storm/storm.ts` names every operation storm draws, and `rules` every rule it checks; a run counts each in its `volume` lines.

```sh
pnpm storm                  # the fixed seeds in tooling/storm/pr-seeds.json and every saved trace, as ci and the gate do (about 20 s)
pnpm storm --minutes <n>    # hunt for n minutes from a random seed it prints (0.5 is half a minute)
pnpm storm --seeds <n>      # hunt n seeds of each mix from a random seed it prints
pnpm storm --from <seed>    # with --minutes or --seeds, start the hunt at this seed
pnpm storm --mix <mix>      # run one mix: blocks, plain, values, or together, where a tab sends its waiting edits in one request
pnpm storm --seed <n>       # replay one seed and save its draws (add --mix plain for a plain seed)
pnpm storm --replay <file>  # replay a saved trace
pnpm storm --fault <id>     # replay the trace of one entry in tests/storm/faults.json
pnpm storm --trace          # with --seed, --replay or --fault, print every event
pnpm storm --out <dir>      # save files here instead of ~/.cache/airdesign/storm
pnpm storm --json           # the same answer as one JSON document on stdout
```

A pull request's check never depends on luck: ci and the gate run the same fixed seeds every time, so a red run is a fault the change brought. The seeds are clean ones picked from a pool of 1,200 to cover every operation and check storm counts in the fewest milliseconds, then the most checks per millisecond, within main's old storm time. New interleavings come from the hunt: run `pnpm storm --minutes 10` on a change to edit order, undo, redraw, two tabs or offline.

Exit 0: every seed kept every rule, and every saved trace replayed as it should. Exit 1: a rule broke, or a saved trace changed; each failure is one line with its rule, its kind when the rule has kinds, the field it is about, its mix, seed and step. Exit 2: a usage or setup mistake, with one line.

## A failure

The first failure of each rule is shrunk, to the fewest draws, steps and actors that still break the same rule, and saved as JSON with its full trace. The lines end with the commands that replay it; the seed alone replays it on any machine, which is what a ci failure gives you:

```
fail edits-kept plain seed 6 step 200: a: type a5-4, delete a5-5 neither landed nor was told
  a seed can hit a fault already on main: pnpm storm --mix plain --seed 6 in a checkout of origin/main checks it
  shrunk to 125 draws over 60 steps with a, b: pnpm storm --replay ~/.cache/airdesign/storm/edits-kept-plain-seed-6.json, or the whole seed anywhere: pnpm storm --mix plain --seed 6
```

Run that command with `--trace` and read the events from the end. Lines that start with two spaces are acts (`a3 rename`, `b2 crash`, `agent start run1`); the rest are deliveries (`a3 edit#9(a3-2) send`, `... lost request`, `... answer ok rev 4`, `a store`), each tagged with its page (`a3` is person a's third page) and request. `-- rest` marks where faults stop and every event is delivered; the probes follow it. A replay is exact: the same draws give the same trace hash, on any machine.

To fix one, write the failing case as a unit test beside the code, fix it, and run the seed again: it must print `clean`.

## Saved traces

`tests/storm/faults.json` keeps the shrunk trace of every fault storm has found, not a seed, so a change to how storm draws seeds cannot drop it. Every run replays every trace.

- `fixed` holds the traces of faults that are fixed. Each must pass on every run, and `back <id>` fails the run if its fault returns. A fixed trace stays with the same draws.
- `tracked` holds a fault main has and nobody has fixed yet, and is empty while there is none. An entry names its rule, kind, field and the step its trace fails at. It excuses one thing only: its own trace failing with exactly that rule, kind and field at that step. A seed run is never excused, so a seed that meets a tracked fault, or any other, fails.

When a tracked trace replays differently:

- `changed <id>`: it now breaks something else first, or at another step. Your change may add a fault on that path; compare `pnpm storm --fault <id>` with origin/main before you touch the entry.
- `fixed <id>`: it no longer fails, so the fault looks fixed. Compare `pnpm storm --fault <id> --trace` here and on origin/main: a fix leaves them the same until close to where origin/main fails, and then the entry moves from `tracked` to `fixed` with the same trace. A trace that parts early moved its path, so shrink a new one.
- `stopped <id>`: it no longer fails, but the same run broke a rule. A new fault can move every path, so fix that first.

The `storm-faults-kept` check refuses an entry that leaves `tracked` any other way, a fixed trace that leaves or changes, and a tracked entry with no step. To track a fault main already has, replay its seed, and add an entry from the saved file: its `rule`, `kind`, `field`, the finding's `step`, and the trace's `mix`, `steps`, `actors` and `draws`.

## How it works

Every choice is one number drawn from a single list: which event runs next, whether a request or its answer is lost, whether it answers 500, `cursor` or `session`, what a person or the agent does. A seed fills the list; a saved list replays it. A draw of 0 means "deliver the oldest event, no fault", so a list that runs out plays on quietly.

- Real: `openDoomDeck` and everything behind it in `packages/live`, and `doom.land`, `doom.landEdit` and undo in `packages/doom`. Blocks come from `packages/taste` (`tests/storm/blocks.ts` names the three and their data), and the agent lands a call through `doom.intentSession`, as `airdesign_execute` does.
- Stand-ins (`tests/storm/stand-ins.ts`): the network, where each request, answer and refusal is an event; the device, where each storage write commits as an event, a polite reload commits every write already called, and a crash drops them; the clock, timers and the turn replay's slices.
- The server is `memoryDoomRemote` on the real landing code. The agent lands edits on it directly, in runs.

The rules are in `tests/storm/rules.ts`. `write-kept` and `binding-kept` are checked as each edit lands on the server and once every tab settles. Each states only what the product promises; `tests/storm/rules.test.ts` keeps the false alarms that taught each rule its limits. The undo rules check values, not only that redo returns: an undo puts back every value the edit wrote and leaves the rest of each layer alone, except a value someone else wrote since, a layer someone else deleted since, and where a layer sits when it is in another frame than before (its size and colour still come back). A run's undo does the same for what the run wrote. An undo is judged against the server's deck just before the edit landed, not the tab's view when it was made: a change another tab landed in between is not the edit's to put back. The cells an edit wrote include the bindings the server changed while landing it, such as a value write that unbinds its field, and a binding comes back field by field with the value it follows. A refused undo must not be refused the same way on the next press.

## Where the parts live

`tests/storm/` holds the simulation in TypeScript, since `tests/` may import `@airdesign/live` and `@airdesign/doom` through their doors and vitest runs its tests when those packages change. `tooling/storm/` holds the command, the seed choice (`tooling/shared/property-seed.mjs`, so each commit runs its own seeds and a seed replays anywhere), the shrinker and the reports. The command loads the TypeScript through `apps/api/src/source-hooks.ts`.
