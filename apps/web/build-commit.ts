import { execFileSync } from "node:child_process"

export type Git = (args: readonly string[]) => string

export const gitIn =
  (folder: string): Git =>
  (args) =>
    execFileSync("git", args, { cwd: folder, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })

export function builtCommit(git: Git): string {
  try {
    if (git(["rev-parse", "--show-prefix"]).trim() !== "") return "unknown"
    const head = git(["rev-parse", "HEAD"]).trim()
    const changed = git(["status", "--porcelain", "--untracked-files=no"]).trim()
    return changed === "" && /^[0-9a-f]{40}$/.test(head) ? head : "unknown"
  } catch {
    return "unknown"
  }
}
