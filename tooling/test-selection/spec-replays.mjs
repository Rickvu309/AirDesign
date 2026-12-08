import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { worktreeFiles } from "../../scripts/git-files.mjs"

export const unreplayed = {
  "deck-wake":
    "its steps are Postgres delivering a notification and a TCP connection dropping, which only a fake pg client inside DeckListen could order edge by edge; apps/api/src/listen-wake.test.ts runs each named schedule against the real listener and Postgres",
  "machine-lock":
    "its checks are separate processes that share flock files and ticket files; tooling/check/machine-lock.test.mjs runs real waiters against them",
}

const testFolders = ["tests", "apps", "packages"]

export const replays = (root, reasons = unreplayed) => {
  const names = [
    ...new Set(worktreeFiles(root, ["specs"]).flatMap((file) => file.match(/^specs\/([^/]+)\//)?.[1] ?? [])),
  ]
  const files = worktreeFiles(root, testFolders).filter(
    (file) =>
      /\.test\.(ts|tsx|mjs)$/.test(file) && !file.split("/").some((part) => part === "node_modules" || part === "dist"),
  )
  const texts = files.map((file) => ({ file, text: fs.readFileSync(path.join(root, file), "utf8") }))
  return names.map((name) => {
    const by = texts
      .filter(({ text }) => text.includes(`specGraph("${name}"`) || text.includes(`topic.name === "${name}"`))
      .map(({ file }) => file)
    return { name, by, reason: reasons[name] ?? null }
  })
}

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const root = path.resolve(path.dirname(self), "..", "..")
  let missing = false
  for (const { name, by, reason } of replays(root)) {
    if (by.length > 0) console.log(`${name} replayed by ${by.join(", ")}`)
    else if (reason !== null) console.log(`${name} has no replay: ${reason}`)
    else {
      console.log(
        `${name} has no replay against the code. Drive its edges through the real functions in a test, or list it in unreplayed in tooling/test-selection/spec-replays.mjs with the reason.`,
      )
      missing = true
    }
  }
  if (missing) process.exit(1)
}
