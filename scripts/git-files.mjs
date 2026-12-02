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
