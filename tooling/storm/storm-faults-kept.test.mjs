import { faultsFault, lostFaults } from "./storm-faults-kept.mjs"
import { same } from "../shared/same.mjs"

const trace = { mix: "blocks", steps: 9, actors: ["a", "b"], draws: [0, 4, 7] }
const entry = { id: "lost-width", rule: "undo-restores", kind: "rebound", field: "box.w", says: "", step: 7, trace }
const main = { tracked: [entry], fixed: [] }

same(
  "a deleted entry is refused and named",
  faultsFault({ base: main, head: { tracked: [], fixed: [] } }),
  'tests/storm/faults.json: "lost-width" is gone. An entry leaves "tracked" only when its fault is fixed, and then moves to "fixed" with the same trace, which pnpm storm replays as a passing test. A fixed trace stays as it is. A tracked entry names the step its trace fails at, and excuses only that trace failing with its rule, kind and field at that step.',
)
same(
  "an entry moved to fixed with its trace passes",
  lostFaults({ base: main, head: { tracked: [], fixed: [entry] } }),
  [],
)
same(
  "an entry moved to fixed with another trace is refused",
  lostFaults({ base: main, head: { tracked: [], fixed: [{ ...entry, trace: { ...trace, draws: [0] } }] } }),
  ['"lost-width" moved to "fixed" with another trace'],
)
same(
  "a tracked entry may take a new trace when storm draws differently",
  lostFaults({ base: main, head: { tracked: [{ ...entry, trace: { ...trace, draws: [1] } }], fixed: [] } }),
  [],
)
same(
  "a tracked entry widened to another field is refused",
  lostFaults({ base: main, head: { tracked: [{ ...entry, field: undefined }], fixed: [] } }),
  ['"lost-width" now names another fault'],
)
same("a fixed trace stays", lostFaults({ base: { tracked: [], fixed: [entry] }, head: { tracked: [], fixed: [] } }), [
  '"lost-width" left "fixed"',
])
same(
  "a fixed trace keeps its draws",
  lostFaults({
    base: { tracked: [], fixed: [entry] },
    head: { tracked: [], fixed: [{ ...entry, trace: { ...trace, draws: [0] } }] },
  }),
  ['"lost-width" has another trace in "fixed"'],
)
same("a list that is new on the branch judges nothing", lostFaults({ base: undefined, head: main }), [])
same(
  "a tracked entry with no step is refused, even when the list is new",
  lostFaults({ base: undefined, head: { tracked: [{ ...entry, step: undefined }], fixed: [] } }),
  ['"lost-width" names no step'],
)
