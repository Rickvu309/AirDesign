import { execFileSync } from "node:child_process"
import { statSync } from "node:fs"
import path from "node:path"

export const worktreeFiles = (root, paths = []) =>
  execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--deduplicate", "--", ...paths],
    {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 16 * 2 ** 20,
    },
  )
    .split("\0")
    .filter((file) => file !== "" && statSync(path.join(root, file), { throwIfNoEntry: false })?.isFile())
    .sort()

export const changedNames = ["diff", "--name-only", "--no-renames"]

export const changedFiles = (root, from, { to, only, paths = [], untracked = false } = {}) => {
  const listed = (args) =>
    execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 64 * 2 ** 20,
      stdio: ["ignore", "pipe", "pipe"],
    })
      .split("\0")
      .filter((file) => file !== "")
  return [
    ...new Set([
      ...listed([
        ...changedNames,
        "-z",
        ...(only ? [`--diff-filter=${only}`] : []),
        from,
        ...(to ? [to] : []),
        "--",
        ...paths,
      ]),
      ...(untracked ? listed(["ls-files", "-z", "--others", "--exclude-standard", "--", ...paths]) : []),
    ]),
  ]
}
