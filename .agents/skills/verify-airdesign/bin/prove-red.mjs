import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, rmSync } from "node:fs"
import path from "node:path"
import { baseTree, installIn } from "./proof.mjs"

const vitest = "node_modules/vitest/vitest.mjs"

export const redTest = async (ctx) => {
  const [file, name] = ctx.redTest.split("::")
  const report = path.join(ctx.scratch, "red.json")
  const args = ["run", file, "-t", name, "--reporter=json", `--outputFile.json=${report}`]
  const counts = () => {
    const read = existsSync(report) ? JSON.parse(readFileSync(report, "utf8")) : {}
    rmSync(report, { force: true })
    return { passed: read.numPassedTests ?? 0, failed: read.numFailedTests ?? 0 }
  }
  await ctx.exec(["node", [vitest, ...args]])
  const head = counts()
  if (head.failed > 0 || head.passed === 0)
    return { status: "FAIL", evidence: `at head ${String(head.passed)} passed, ${String(head.failed)} failed` }
  const commit = ctx.git(["rev-parse", "--verify", `${ctx.base}^{commit}`])
  const carry = [{ file, added: false, bytes: readFileSync(path.join(ctx.repo, file)) }]
  const dir = baseTree(ctx.repo, commit, carry, path.join(ctx.scratch, "trees"))
  try {
    installIn(dir)
    await ctx.exec(["node", [vitest, ...args]], { cwd: dir })
    const base = counts()
    if (base.failed === 0)
      return {
        status: "FAIL",
        evidence: `not red at ${commit.slice(0, 8)} with the head's ${file}: ${String(base.passed)} passed, 0 failed`,
      }
    return {
      status: "PASS",
      evidence: `red at ${commit.slice(0, 8)} with the head's test file (${String(base.failed)} failed), green at head (${String(head.passed)} passed)`,
    }
  } finally {
    execFileSync("git", ["worktree", "remove", "--force", dir], { cwd: ctx.repo, stdio: "ignore" })
  }
}
