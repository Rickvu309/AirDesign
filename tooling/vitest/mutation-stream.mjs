import fs from "node:fs"

export const streamVariable = "AIRDESIGN_MUTATION_STREAM"

const write = (line) => fs.appendFileSync(process.env[streamVariable], `${JSON.stringify(line)}\n`)

class Stream {
  static inject = []

  onMutationTestingPlanReady({ mutantPlans }) {
    write({ planned: mutantPlans.map(({ mutant }) => mutant.fileName) })
  }

  onMutantTested({ id, fileName, location, replacement, status, coveredBy }) {
    write({ tested: { id, fileName, location, replacement, status, coveredBy } })
  }
}

export const strykerPlugins = [{ kind: "Reporter", name: "airdesign-stream", injectableClass: Stream }]
