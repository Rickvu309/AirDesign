import { reportChanged } from "./check-mutation.mjs"
import { outOfTime, untested } from "./mutation-says.mjs"
import { scratchProject, vitestTest } from "./check-mutation-scratch.mjs"
import { same } from "../shared/same.mjs"

const project = scratchProject("check-mutation-changed")
const { write, git, commit, said, options } = project
const clampTest = "packages/core/src/clamp.test.ts"
const run = async (select, more) => {
  said.length = 0
  return { code: await reportChanged("base", options(select, more)), text: said.join("\n") }
}

try {
  write("packages/core/src/clamp.ts", "export const clamp = (x: number) => x\n")
  write(clampTest, vitestTest("clamp", "./clamp", [["5", "5"]]))
  commit("base")
  git("tag", "base")

  write("packages/core/src/clamp.ts", "export const clamp = (x: number) => (x < 0 ? 0 : x)\n")
  commit("Clamp below zero, with a test that never tries a negative")

  const weak = await run(() => [clampTest])
  same("a change whose test misses a planted fault still passes the job", weak.code, 0)
  same(
    "the survivor is named by file, line and the change planted",
    weak.text.split("\n").filter((line) => line.startsWith("survived")),
    ["survived packages/core/src/clamp.ts:1  x < 0 -> false", "survived packages/core/src/clamp.ts:1  x < 0 -> x <= 0"],
  )
  same(
    "the score is printed",
    weak.text.split("\n").filter((line) => line.startsWith("mutants")),
    ["mutants 5  killed 3  survived 2  no-coverage 0  timeout 0  errors 0  score 60%"],
  )

  const late = await run(() => [clampTest], { within: 0.3 })
  same(
    "a run stopped at its budget before it planted a fault fails, and says what to lower",
    [late.code, late.text.split("\n").at(-1)],
    [1, outOfTime(["packages/core/src/clamp.ts"])],
  )

  const none = await run(() => [])
  same("a change no test is chosen for fails the job", none.code, 1)
  same(
    "it says why planting nothing is a fault",
    none.text,
    "No mutant ran on packages/core/src/clamp.ts, though they changed and hold code. That is a fault: a mutation check that plants nothing passes every weak test, so name the tests these files need in tooling/vitest/check-mutation.mjs, or fix why Stryker found none.",
  )

  const unfound = await run(() => ["packages/core/src/missing.test.ts"])
  same("a change whose chosen tests vitest cannot find fails the job", unfound.code, 1)
  same("and says so in the same words", unfound.text.endsWith("or fix why Stryker found none."), true)

  write(
    "packages/core/src/clamp.ts",
    "export type Unit = number\nexport const clamp = (x: number) => (x < 0 ? 0 : x)\n",
  )
  commit("Name the unit")
  git("tag", "-f", "base", "HEAD^")
  write(
    "packages/core/src/clamp.ts",
    "export type Unit = number | bigint\nexport const clamp = (x: number) => (x < 0 ? 0 : x)\n",
  )
  commit("Widen the unit")
  git("tag", "-f", "base", "HEAD^")
  const typeOnly = await run(() => [clampTest])
  same("a change of types alone plants nothing and passes", typeOnly.code, 0)
  same(
    "and says the changed lines hold nothing to change",
    typeOnly.text.includes(
      "The changed lines hold nothing Stryker can change, such as types, imports or removed lines.",
    ),
    true,
  )

  write("packages/core/src/limit.ts", "let cached: number | undefined\nexport const limit = () => (cached ??= 3 + 1)\n")
  write(
    "packages/core/src/limit.test.ts",
    'import { expect, test } from "vitest"\nimport { limit } from "./limit"\ntest("warms the cache", () => { limit() })\ntest("is four", () => expect(limit()).toBe(4))\n',
  )
  commit("Cache a limit, and check it in a later test")
  git("tag", "-f", "base", "HEAD^")
  const cached = await run(() => ["packages/core/src/limit.test.ts"])
  same(
    "a mutant inside a cache that a later test checks is caught, though only the first caller covered it",
    cached.text.split("\n").filter((line) => line.startsWith("survived") || line.startsWith("mutants")),
    ["mutants 3  killed 3  survived 0  no-coverage 0  timeout 0  errors 0  score 100%"],
  )

  write("packages/core/src/wrap.ts", "export const wrap = (x: number) => (x > 9 ? 0 : x)\n")
  write(clampTest, `import "./wrap"\n${vitestTest("clamp", "./clamp", [["5", "5"]])}`)
  commit("Wrap above nine, loaded by the package's tests and called only from another package")
  git("tag", "-f", "base", "HEAD^")
  const elsewhere = await run(() => [clampTest])
  same(
    "a change no test in its own package checks fails the job, and says a test elsewhere is not counted",
    [elsewhere.code, elsewhere.text.split("\n").at(-1)],
    [1, untested(["packages/core/src/wrap.ts"], 1)],
  )
} finally {
  project.remove()
}
