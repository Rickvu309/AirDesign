import { ratchet } from "./check-mutation.mjs"
import { scratchProject, sign, signCases, vitestTest } from "./check-mutation-scratch.mjs"
import { same } from "../shared/same.mjs"

const project = scratchProject("check-mutation-ratchet")
const { write, git, commit, said, options, record } = project
const run = async (base) => {
  said.length = 0
  return { code: await ratchet(base, options(project.testsBeside)), text: said.join("\n") }
}

try {
  write("packages/core/src/a.ts", sign)
  write("packages/core/src/a.test.ts", vitestTest("sign", "./a", signCases))
  record({ "packages/core/src/a.ts": 100 })
  commit("base")
  git("tag", "base")

  write("packages/core/src/a.test.ts", vitestTest("sign", "./a", signCases.slice(0, 1).concat(signCases.slice(2))))
  commit("Drop the test at zero")
  const weaker = await run("base")
  same("a push that lowers a core file's score below its record fails main", weaker.code, 1)
  same(
    "it names the survivor the dropped test caught",
    weaker.text.split("\n").filter((line) => line.startsWith("survived")),
    ["survived packages/core/src/a.ts:1  x > 0 -> x >= 0"],
  )
  same(
    "it says the score, the record and why main fails",
    weaker.text.split("\n").filter((line) => line.startsWith("packages/core/src/a.ts")),
    [
      "packages/core/src/a.ts: score 85.7% is below its record of 100%",
      "packages/core/src/a.ts fell below its record, and the changed files hold 1 surviving mutants against 0 on the parent. A test got weaker or new code came without one: write a test that kills each survivor listed above.",
    ],
  )
  same("the parent's files are back as the push has them", git("status", "--porcelain"), "")

  git("tag", "weaker")
  write("packages/core/src/c.ts", "export const c = (x: number) => x + 1\n")
  commit("Add a file with no record")
  const unrecorded = await run("weaker")
  same("a push that changes no recorded file runs nothing and passes", unrecorded.code, 0)
  same(
    "it says how to record one",
    unrecorded.text,
    "No core file with a recorded score changed since weaker, nor a test of one, so no score moves. Record one with pnpm check:mutation --record <file>.",
  )
} finally {
  project.remove()
}
