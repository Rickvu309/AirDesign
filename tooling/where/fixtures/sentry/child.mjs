import fs from "node:fs"
import { runner } from "../../../land-pull/land-git.mjs"
import { sentryReader, tokenVariable, whereErrors } from "../../errors.mjs"

const [repo, since] = process.argv.slice(2)
const token = process.env[tokenVariable]
const argumentsHoldToken = () => fs.readFileSync("/proc/self/cmdline", "utf8").includes(token)
let seen
const fetch = async () => {
  seen = argumentsHoldToken()
  return new Response(JSON.stringify({ detail: "Invalid token" }), { status: 401 })
}
const code = await whereErrors({
  args: { since },
  env: process.env,
  git: runner("git", repo),
  reader: (settings) => sentryReader({ ...settings, fetch }),
  deployments: () => new Map(),
  live: async () => [{ label: "production API", commit: since }],
  say: (text) => console.log(text),
})
console.log(JSON.stringify({ argumentsHoldToken: seen ?? argumentsHoldToken(), tokenInEnvironment: Boolean(token) }))
process.exit(code)
