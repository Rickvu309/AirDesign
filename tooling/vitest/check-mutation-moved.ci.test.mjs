import { ratchet } from "./check-mutation.mjs"
import { scratchProject, sign, signCases, vitestTest } from "./check-mutation-scratch.mjs"
import { same } from "../shared/same.mjs"

const project = scratchProject("check-mutation-moved")
const { write, git, commit, said, options, record } = project
const run = async (base) => {
  said.length = 0
  return { code: await ratchet(base, options(project.testsBeside)), text: said.join("\n") }
}

try {
  const twice = "export const twice = (x: number) => x * 2\n"
  write("packages/core/src/a.ts", `${sign}${twice}`)
  write(
    "packages/core/src/a.test.ts",
    `${vitestTest("sign", "./a", signCases)}${vitestTest("twice", "./a", [["0", "0"]]).replace(/^import \{ expect, test \} from "vitest"\n/, "")}`,
  )
  record({ "packages/core/src/a.ts": 100 })
  commit("A file with a tested sign and a weakly tested twice")
  git("tag", "moved-base")
  write("packages/core/src/a.ts", twice)
  write("packages/core/src/a.test.ts", vitestTest("twice", "./a", [["0", "0"]]))
  write("packages/core/src/b.ts", sign)
  write("packages/core/src/b.test.ts", vitestTest("sign", "./b", signCases))
  commit("Move sign to its own file")
  const moved = await run("moved-base")
  same("a file that falls below its record only because tested code moved out passes", moved.code, 0)
  same(
    "it says code moved and no test got weaker",
    moved.text.split("\n").filter((line) => line.startsWith("packages/core/src/a.ts")),
    [
      "packages/core/src/a.ts: score 50% is below its record of 100%",
      "packages/core/src/a.ts fell below its record, yet the changed files hold 1 surviving mutants against 1 on the parent: code moved between files or the record is stale, and no test got weaker",
    ],
  )
} finally {
  project.remove()
}
