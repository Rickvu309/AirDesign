import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { test } from "node:test"
import { configFile, licenceFaults, mitSha256, mitText, setConfig, spdxTemplate, writeLicence } from "./licence.mjs"
import { config, put, repo } from "./fixtures/licence-repo.mjs"

test("LICENSE is SPDX's MIT text, byte for byte, with the holder and year from licence.json", () => {
  assert.equal(createHash("sha256").update(mitText(spdxTemplate)).digest("hex"), mitSha256)
  assert.equal(mitSha256, "b05785f9f18e6716bab63424b11454513b9943a222595b70411009202fc592b5")
  const root = repo({ settings: config({ holder: "Example Studio Ltd", trademark: "yes" }) })
  writeLicence(root)
  const licence = fs.readFileSync(path.join(root, "LICENSE"), "utf8")
  assert.equal(
    licence.replace("Copyright (c) 2026 Example Studio Ltd", "Copyright (c) <year> <copyright holders>"),
    mitText(spdxTemplate),
  )
  assert.match(licence, /^MIT License\n\nCopyright \(c\) 2026 Example Studio Ltd\n\nPermission is hereby granted/)
  assert.equal(fs.readFileSync(path.join(root, "plugins/airdesign/LICENSE"), "utf8"), licence)
})

test("only MIT can be set, and a refused set writes nothing", () => {
  const root = repo({ settings: config({ holder: "Example Studio Ltd", trademark: "yes" }) })
  writeLicence(root)
  const before = fs.readFileSync(path.join(root, configFile), "utf8")
  for (const id of ["AGPL-3.0-only", "AGPL-3.0-or-later", "GPL-3.0-only", "Apache-2.0"])
    assert.throws(() => setConfig(root, [`product=${id}`]), /product must be MIT/)
  assert.equal(fs.readFileSync(path.join(root, configFile), "utf8"), before)
  assert.match(fs.readFileSync(path.join(root, "LICENSE"), "utf8"), /^MIT License/)
  fs.writeFileSync(path.join(root, configFile), before.replace('"MIT"', '"AGPL-3.0-only"'))
  assert.deepEqual(licenceFaults(root), [
    "product must be MIT: AirDesign is under the MIT License, and the tool offers no other",
  ])
})

test("setting MIT a second time writes nothing", () => {
  const root = repo({ settings: config({ holder: "Example Studio Ltd", trademark: "yes" }) })
  setConfig(root, ["product=MIT"])
  const files = execFileSync("git", ["ls-files", "--others"], { cwd: root, encoding: "utf8" }).trim().split("\n")
  const stamp = () =>
    files.map((file) => [
      file,
      fs.statSync(path.join(root, file)).mtimeMs,
      fs.readFileSync(path.join(root, file), "utf8"),
    ])
  const first = stamp()
  setConfig(root, ["product=MIT"])
  assert.deepEqual(
    stamp().filter(([file]) => file !== configFile),
    first.filter(([file]) => file !== configFile),
  )
})

test("every manifest says MIT, and one that says anything else is refused", () => {
  const root = repo({ settings: config({ holder: "Example Studio Ltd", trademark: "yes" }) })
  writeLicence(root)
  for (const file of ["package.json", "packages/doom/package.json", "apps/web/package.json"])
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, file), "utf8")).license, "MIT", file)
  put(
    root,
    "tooling/trial/package.json",
    '{\n  "name": "@airdesign/trial",\n  "license": "ISC",\n  "private": true\n}\n',
  )
  assert.match(
    licenceFaults(root).join("\n"),
    /tooling\/trial\/package\.json must say "license": "MIT"\. Fix it: pnpm regen --only licence/,
  )
  writeLicence(root)
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, "tooling/trial/package.json"), "utf8")).license, "MIT")
  assert.deepEqual(licenceFaults(root), [])
})

test("no file names AGPL, Affero or a commercial licence, except a third party's own notice and this tool", () => {
  const root = repo({ settings: config({ holder: "Example Studio Ltd", trademark: "yes" }) })
  writeLicence(root)
  put(root, "apps/site/src/pages/enterprise.astro", "<p>Free under AGPL-3.0.</p>\n")
  put(root, "docs/history.md", "The GNU Affero licence.\n")
  put(root, "apps/site/src/plans/plans.ts", 'export const x = "A Commercial Licence"\n')
  put(root, "apps/site/src/pages/licence.astro", "<p>Licensed under AGPLv3.</p>\n")
  put(root, "docs/sales.md", "Ask for a commercial-licence.\n")
  put(root, "apps/web/src/slide-list-drag.ts", "export const dragPlace = 1\n")
  put(root, "packages/taste/files/cards/box-plot.json", '{ "note": "bagplots" }\n')
  put(root, "apps/web/src/icons/LICENSE", "ISC License, not AGPL.\n")
  put(root, "tooling/licence/licence.rule.md", "No AGPL.\n")
  const faults = licenceFaults(root)
  assert.deepEqual(
    faults.map((fault) => fault.slice(0, fault.indexOf(" "))),
    [
      "apps/site/src/pages/enterprise.astro",
      "apps/site/src/pages/licence.astro",
      "apps/site/src/plans/plans.ts",
      "docs/history.md",
      "docs/sales.md",
    ],
  )
  assert.match(faults[0], /names AGPL, Affero or a commercial licence, but AirDesign is under the MIT License alone/)
})
