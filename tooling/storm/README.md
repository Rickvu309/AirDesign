# storm

`pnpm storm` runs AirDesign's real edit code, two people and an agent editing one deck, across reloads, crashes, offline and back, with undo, under thousands of seeded orderings and failures. It checks that no edit is lost and replays any failure exactly.

```sh
pnpm storm                  # 1,600 seeds from the one this commit picks, as ci does (about 25 s)
pnpm storm --seeds <n>      # run n seeds
pnpm storm --minutes <n>    # run seeds for n minutes, for a longer hunt (0.5 is half a minute)
pnpm storm --from <seed>    # start at this seed instead of the commit's
pnpm storm --seed <n>       # replay one seed and save its draws
pnpm storm --replay <file>  # replay a saved list of draws
pnpm storm --trace          # with --seed or --replay, print every event
pnpm storm --out <dir>      # save files here instead of ~/.cache/airdesign/storm
pnpm storm --json           # the same answer as one JSON document on stdout
```

Exit 0: every seed kept every rule. Exit 1: a rule broke; each failure is one line with its rule, seed and step. Exit 2: a usage or setup mistake, with one line.

## A failure

The first failure of each rule is shrunk, to the fewest draws, steps and actors that still break the same rule, and saved as JSON with its full trace. The lines end with the commands that replay it; the seed alone replays it on any machine, which is what a ci failure gives you:

```
fail edits-kept seed 6 step 200: a: type a5-4, delete a5-5 neither landed nor was told
  a seed can hit a fault already on main: pnpm storm --seed 6 in a checkout of origin/main checks it
  shrunk to 125 draws over 60 steps with a, b: pnpm storm --replay ~/.cache/airdesign/storm/edits-kept-seed-6.json, or the whole seed anywhere: pnpm storm --seed 6
```

Run that command with `--trace` and read the events from the end. Lines that start with two spaces are acts (`a3 rename`, `b2 crash`, `agent start run1`); the rest are deliveries (`a3 edit#9(a3-2) send`, `... lost request`, `... answer ok rev 4`, `a store`), each tagged with its page (`a3` is person a's third page) and request. `-- rest` marks where faults stop and every event is delivered; the probes follow it. A replay is exact: the same draws give the same trace hash, on any machine.

To fix one, write the failing case as a unit test beside the code, fix it, and run the seed again: it must print `clean`. Keep the seed as a test in `tests/storm/storm.test.ts`.

## How it works

Every choice is one number drawn from a single list: which event runs next, whether a request or its answer is lost, whether it answers 500, `cursor` or `session`, what a person or the agent does. A seed fills the list; a saved list replays it. A draw of 0 means "deliver the oldest event, no fault", so a list that runs out plays on quietly.

- Real: `openDoomDeck` and everything behind it in `packages/live`, and `doom.land`, `doom.landEdit` and undo in `packages/doom`.
- Stand-ins (`tests/storm/stand-ins.ts`): the network, where each request, answer and refusal is an event; the device, where each storage write commits as an event, a polite reload commits every write already called, and a crash drops them; the clock, timers and the turn replay's slices.
- The server is `memoryDoomRemote` on the real landing code. The agent lands edits on it directly, in runs.

The rules are in `tests/storm/rules.ts`. Each states only what the product promises; `tests/storm/rules.test.ts` keeps the false alarms that taught each rule its limits. The undo rules check values, not only that redo returns: an undo puts back every value the edit wrote and leaves the rest of each layer alone, except a value someone else wrote since, a layer someone else deleted since, and where a layer sits when it is in another frame than before (its size and colour still come back). A run's undo does the same for what the run wrote. A refused undo must not be refused the same way on the next press.

## Where the parts live

`tests/storm/` holds the simulation in TypeScript, since `tests/` may import `@airdesign/live` and `@airdesign/doom` through their doors and vitest runs its tests when those packages change. `tooling/storm/` holds the command, the seed choice (`scripts/property-seed.mjs`, so each commit runs its own seeds and a seed replays anywhere), the shrinker and the reports. The command loads the TypeScript through `apps/api/src/source-hooks.ts`.
