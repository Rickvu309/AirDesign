import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { worktreeFiles } from "../shared/git-files.mjs"
import { same } from "../shared/same.mjs"
import { quietGrepFaults } from "./quiet-grep.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

const fault = (line) =>
  `walk.sh:${String(line)} pipes into a quiet grep. grep leaves at the first match, the command before it is cut off, and under pipefail a match then counts as a failure. Read all of the input first, as found() does in tests/self-host/walk.sh, or test the text with [[ ]].`

same(
  "a log piped into a quiet grep is refused, with any flags beside the q",
  quietGrepFaults(
    "walk.sh",
    [
      'compose logs app | grep -q "ready" || fail "not ready"',
      'if compose logs | grep -qF "$secret"; then fail "leaked"; fi',
      "docker logs box 2>&1 |grep -Eq 'listening'",
      "emcc --version | head -1 | grep --quiet ' 4 '",
      'compose logs app | grep -i -q "ready"',
      "docker logs box |& grep -q 'listening'",
      "compose logs app |",
      '  grep -q "ready" || fail "not ready"',
      "compose logs app | \\",
      '  grep -qx "ready"',
    ].join("\n"),
  ),
  [fault(1), fault(2), fault(3), fault(4), fault(5), fault(6), fault(7), fault(9)],
)
same(
  "a quiet grep of a file, an or, a grep that prints and the helper are allowed",
  quietGrepFaults(
    "walk.sh",
    [
      'if grep -qiE "docker login" "$out/up.log"; then fail "asked"; fi',
      '[ "$code" -eq 124 ] || grep -q "timed out" "$log"',
      "last=$(compose logs app | grep ready | tail -n 1)",
      'compose logs app | found -x "$line" || fail "missing"',
      '[ -f "$log" ] ||',
      '  grep -q "timed out" "$log"',
      "compose logs app | grep -c ready",
    ].join("\n"),
  ),
  [],
)

const files = worktreeFiles(root, ["*.sh"])
const faults = files.flatMap((file) => quietGrepFaults(file, fs.readFileSync(path.join(root, file), "utf8")))
if (faults.length > 0) {
  console.error(faults.map((line) => `FAIL ${line}`).join("\n"))
  process.exit(1)
}
console.log(`quiet-grep: ${String(files.length)} shell scripts pipe nothing into a quiet grep`)
