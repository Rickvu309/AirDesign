import { execFileSync } from "node:child_process"
import { fixtureGit } from "../shared/fixture-git.mjs"

export const gitIn =
  (folder) =>
  (...args) =>
    execFileSync("git", args, { cwd: folder, encoding: "utf8", env: fixtureGit() }).trim()

export const whereRepo = (root, repository) => {
  execFileSync("git", ["init", "-q", "-b", "main", root], { env: fixtureGit() })
  const git = gitIn(root)
  git("config", "user.email", "where@example.com")
  git("config", "user.name", "where")
  git("remote", "add", "origin", `https://github.com/${repository}.git`)
  return git
}
