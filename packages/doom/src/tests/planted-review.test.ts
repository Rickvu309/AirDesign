import { expect, test } from "vitest"

const onActions = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.GITHUB_ACTIONS

test("planted unit failure for the PR 3189 review", () => {
  expect(onActions === "true" ? "red on ci" : "green here").toBe("green here")
})
