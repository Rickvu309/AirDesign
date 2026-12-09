import { checkSteps } from "../check/check-steps.mjs"
import { ciAlsoRuns } from "./gate.mjs"
import { same } from "../shared/same.mjs"

const nothingElse = { everything: false, parts: {}, unitTests: [], readers: [] }

same(
  "a check that only ci runs, whose script the change adds or edits, runs in the gate too",
  checkSteps.affectedGateStages({
    tests: [],
    tooling: [],
    packages: [],
    changed: ["tooling/storm/storm-faults-kept.mjs"],
  }),
  [[["storm-faults-kept", "node", ["tooling/storm/storm-faults-kept.mjs"]]]],
)
same(
  "the gate names the checks it leaves to ci, and not the one it ran",
  [
    checkSteps.skippedByGate([]).includes("storm-faults-kept"),
    checkSteps.skippedByGate(["tooling/storm/storm-faults-kept.mjs"]).includes("storm-faults-kept"),
  ],
  [true, false],
)
same(
  "and says so in its last lines",
  ciAlsoRuns(nothingElse, 0, 0, ["block-names-kept", "spec-drift"]).at(-1),
  "the checks the gate does not run: block-names-kept, spec-drift",
)
