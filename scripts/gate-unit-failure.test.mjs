import { checkSteps } from "./check-steps.mjs"
import { runGate } from "./gate.mjs"

const same = (what, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${what}\n${JSON.stringify(actual)}\n${JSON.stringify(expected)}`)
  }
}

const slowly = (failing) => {
  const finished = []
  const result = runGate({
    later: async () =>
      checkSteps.affectedGateStages({ tests: ["a.test.ts"], tooling: ["b.test.mjs"], packages: ["apps/web"] }),
    run: async ([name]) => {
      if (name === "build" || name === "script-tests") await new Promise((resolve) => setTimeout(resolve, 50))
      finished.push(name)
      return failing.includes(name) ? 1 : 0
    },
    stamp: () => {
      throw new Error("a failed gate stamped")
    },
  })
  return result.then(({ failed, ranSteps }) => ({ failed, ranSteps, finished }))
}
const unitFirst = await slowly(["unit-tests"])
same(
  "a unit test failure waits for the build and the script tests, so a rerun that passes means every step passed",
  [unitFirst.failed, unitFirst.ranSteps, ["build", "script-tests"].every((name) => unitFirst.finished.includes(name))],
  [["unit-tests"], true, true],
)
same(
  "a build that fails after the unit tests failed is reported too",
  (await slowly(["unit-tests", "build"])).failed.toSorted(),
  ["build", "unit-tests"],
)
console.log("gate unit-failure tests passed")
