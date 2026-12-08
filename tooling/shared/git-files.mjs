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

export const renamedFiles = (root, from, to) => {
  const words = execFileSync("git", ["diff", "-M", "--name-status", "-z", from, ...(to ? [to] : [])], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 2 ** 20,
    stdio: ["ignore", "pipe", "pipe"],
  }).split("\0")
  const renames = new Map()
  for (let at = 0; at < words.length - 1;) {
    const letter = words[at][0]
    if (letter === "R") renames.set(words[at + 1], words[at + 2])
    at += letter === "R" || letter === "C" ? 3 : 2
  }
  return renames
}
