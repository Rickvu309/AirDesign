import assert from "node:assert/strict"
import fs from "node:fs"
import { createServer } from "node:http"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { worktreeFiles } from "../shared/git-files.mjs"
import { call } from "../../.agents/skills/verify-airdesign/bin/api-call.mjs"
import { deckFormat, formatHeader } from "../../packages/catalog/src/deck-format.ts"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const named = /\bformatHeaders?\b|x-airdesign-format/
const sender = /(?<![.\w])fetch\w*\(/
const deckPath = /\/doom\/|\/present\/|\/guest\/|\bguestFoldPath\b|\bpresentFoldPath\b|\$\{path(?:name)?\}/
const exempt = new Map([
  [
    ".agents/skills/verify-airdesign/journeys/connected-agents.mjs",
    "sends OAuth form and MCP calls, which carry no deck",
  ],
])

export function unnamedSenders(files) {
  return files
    .filter(({ file, text }) => !exempt.has(file) && !named.test(text))
    .filter(({ text }) => text.split("\n").some((line) => sender.test(line) && deckPath.test(line)))
    .map(
      ({ file }) =>
        `${file} asks for a deck without ${formatHeader}. Spread formatHeaders from packages/catalog/src/deck-format.ts into the request headers, so pnpm older-clients never counts this script as a client with no format.`,
    )
}

const found = worktreeFiles(root, [
  ...["tooling", "tests", "scripts", ".agents"].flatMap((folder) =>
    ["ts", "tsx", "mjs"].map((extension) => `:(glob)${folder}/**/*.${extension}`),
  ),
])
  .filter(
    (file) =>
      !file.endsWith("format-named.test.mjs") && !file.includes("/fixtures/") && !file.includes("boundary-fixtures"),
  )
  .map((file) => ({ file, text: fs.readFileSync(path.join(root, file), "utf8") }))

assert.deepEqual(unnamedSenders(found), [])

assert.equal(
  unnamedSenders([{ file: "tooling/deploy/other.mjs", text: "await fetched(`${origin}/doom/open`, init)\n" }]).length,
  1,
)
assert.match(
  unnamedSenders([{ file: "tests/browser/helper.ts", text: "const r = await fetch(`${origin}${path}`, init)\n" }])[0],
  /^tests\/browser\/helper\.ts asks for a deck without x-airdesign-format\. Spread formatHeaders/,
)
assert.deepEqual(
  unnamedSenders([
    { file: "tooling/deploy/ok.mjs", text: "fetch(`${origin}/doom/open`, { headers: formatHeaders })\n" },
  ]),
  [],
)
assert.deepEqual(unnamedSenders([{ file: "tooling/x.mjs", text: 'await fetch("https://example.com/data")\n' }]), [])

const seen = []
const server = createServer((req, res) => {
  seen.push(req.headers[formatHeader])
  res.writeHead(200, { "content-type": "application/json" })
  res.end("{}")
})
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
try {
  const origin = `http://127.0.0.1:${String(server.address().port)}`
  await call(origin, "POST", "/doom/open", { deck: "d" }, "cookie=1")
  await call(origin, "POST", "/doom/open", { deck: "d" }, undefined, { "x-other": "1" })
} finally {
  server.close()
}
assert.deepEqual(seen, [String(deckFormat), String(deckFormat)])
