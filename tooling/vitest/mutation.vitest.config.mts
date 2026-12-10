import { defineConfig } from "vitest/config"
import checkedConfig from "../../vitest.config.mts"
import { testFilesByProject } from "../test-selection/unit-test-files.mjs"
import { mutationTestsVariable } from "./check-mutation.mjs"

const instrumentedTestTimeoutMilliseconds = 60_000

const chosen = testFilesByProject("", JSON.parse(process.env[mutationTestsVariable] ?? "[]"))

export default defineConfig({
  ...checkedConfig,
  test: {
    ...checkedConfig.test,
    testTimeout: instrumentedTestTimeoutMilliseconds,
    projects: (checkedConfig.test?.projects ?? []).flatMap((project) => {
      if (typeof project !== "object" || project instanceof Promise || !("test" in project)) return []
      const include = chosen[project.test?.name as keyof typeof chosen] ?? []
      return include.length === 0 ? [] : [{ ...project, test: { ...project.test, include } }]
    }),
  },
})
