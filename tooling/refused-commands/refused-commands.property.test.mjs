import { fileURLToPath } from "node:url"
import fc from "fast-check"
import { propertyParameters } from "../shared/property-seed.mjs"
import { refusedCommand } from "./refused-commands.mjs"

const file = fileURLToPath(import.meta.url)

const refused = [
  ["git stash", "stash"],
  ["git stash pop", "stash"],
  ["git -C /tmp/w stash apply", "stash"],
  ["git commit -n -m x", "commit"],
  ["git commit -qn -m x", "commit"],
  ["git commit --no-verify -m x", "commit"],
  ["git commit --no-v -m x", "commit"],
  ["git commit --no-ver -m x", "commit"],
  ["git -c core.hooksPath=/dev/null commit -m x", "commit"],
  ["git push --no-verify origin x", "push"],
  ["git push --no-ve origin x", "push"],
  ["git push origin :green", "green"],
  ["gh api -X DELETE repos/o/r/git/refs/heads/green", "green"],
  ["gh pr edit 1 --body x", "body"],
  ["pkill node", "kill"],
  ["killall -9 node", "kill"],
  ["pgrep node | xargs kill", "kill"],
]

const allowed = [
  "git status",
  "git commit -m x",
  "git commit --verbose -m x",
  "git push origin x",
  "git log --grep stash",
  "git stash list",
  "git stash show -p stash@{1}",
  "kill 123",
  "ps aux",
  "gh pr view 1",
  "echo git stash",
]

const wrappers = [
  "timeout 600",
  "timeout -s KILL 60",
  "timeout --preserve-status 5m",
  "nice",
  "nice -n 5",
  "nice -5",
  "env",
  "env -u HOME",
  "FOO=1",
  "command",
  "exec",
  "exec -a name",
  "time",
  "time -p",
  "nohup",
  "sudo",
  "sudo -u root",
  "xargs",
  "xargs -n 1",
  "stdbuf -oL",
  "setsid",
  "ionice -c 3",
  "flock /tmp/lock",
]

const compounds = [
  (core) => `{ ${core}; }`,
  (core) => `( ${core} )`,
  (core) => `if true; then ${core}; fi`,
  (core) => `if false; then :; else ${core}; fi`,
  (core) => `if ${core}; then :; fi`,
  (core) => `for i in 1; do ${core}; done`,
  (core) => `while false; do ${core}; done`,
  (core) => `until ${core}; do :; done`,
  (core) => `! ${core}`,
  (core) => `true && ${core}`,
  (core) => `false || ${core}`,
  (core) => `echo x | ${core}`,
  (core) => `out=$(${core})`,
  (core) => `case x in x) ${core};; esac`,
]

const quoting = [
  (core) => `eval '${core}'`,
  (core) => `watch -n 2 '${core}'`,
  (core) => `watch -d ${core}`,
  (core) => `bash -c '${core}'`,
  (core) => `sh -lc '${core}'`,
  (core) => `env -S '${core}'`,
  (core) => `flock /tmp/lock -c '${core}'`,
]

const layer = fc.oneof(
  fc.constantFrom(...wrappers).map((wrapper) => (core) => `${wrapper} ${core}`),
  fc.constantFrom(...compounds),
)
const wrapping = fc
  .tuple(fc.array(layer, { maxLength: 3 }), fc.option(fc.constantFrom(...quoting)))
  .map(([layers, quote]) => (core) => {
    const inner = layers.reduce((line, wrap) => wrap(line), core)
    return quote === null ? inner : quote(inner)
  })

let index = 0
const check = (test, property, numRuns) => {
  fc.assert(property, propertyParameters({ env: process.env, parameters: { numRuns }, file, test, index }))
  index += 1
}

check(
  "refuses a blocked command however the shell wraps it",
  fc.property(fc.constantFrom(...refused), wrapping, ([core, kind], wrap) => {
    const line = wrap(core)
    const refusal = refusedCommand(line)?.kind
    if (refusal !== kind) throw new Error(`${JSON.stringify(line)} gave ${String(refusal)}, expected ${kind}`)
  }),
  3000,
)

check(
  "lets a harmless command through however the shell wraps it",
  fc.property(fc.constantFrom(...allowed), wrapping, (core, wrap) => {
    const line = wrap(core)
    const refusal = refusedCommand(line)?.kind
    if (refusal !== undefined) throw new Error(`${JSON.stringify(line)} was refused as ${refusal}`)
  }),
  3000,
)
