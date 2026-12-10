import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { gzipSync } from "node:zlib"
import {
  answerFaults,
  configFile,
  holderNamed,
  legalKeys,
  importFaults,
  licenceFaults,
  manifestLicence,
  placeholder,
  setConfig,
  withLicence,
  writeLicence,
} from "./licence.mjs"

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const agpl = fs.readFileSync(path.join(repoRoot, "LICENSE"))

const put = (root, file, text) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  fs.writeFileSync(path.join(root, file), text)
}

const config = (extra = {}) => ({
  holder: placeholder,
  year: 2026,
  product: "AGPL-3.0-only",
  mit: ["plugins/airdesign"],
  trademark: "draft",
  contributorTerms: "off",
  history: "unanswered",
  marks: [{ name: "The Example mark", owner: "Example Inc", files: ["apps/web/src/example-mark.svg"] }],
  ownArtwork: [{ file: "apps/web/public/favicon-art.svg", reason: "the tab icon, drawn by us" }],
  thirdParty: [
    { name: "Icons", licence: "ISC", files: ["apps/web/src/icons/LICENSE"], fingerprints: ["l16 6.5a.5.5 0 0 1"] },
  ],
  ...extra,
})

const repo = ({ licence = true, settings = config() } = {}) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "licence-"))
  execFileSync("git", ["init", "-q"], { cwd: root })
  if (licence) fs.writeFileSync(path.join(root, "LICENSE"), agpl)
  put(root, configFile, `${JSON.stringify(settings, null, 2)}\n`)
  put(root, "package.json", '{\n  "name": "airdesign",\n  "version": "0.0.1",\n  "private": true\n}\n')
  put(
    root,
    "packages/doom/package.json",
    '{\n  "name": "@airdesign/doom",\n  "version": "0.0.0",\n  "private": true\n}\n',
  )
  put(root, "apps/web/package.json", '{\n  "name": "web",\n  "private": true\n}\n')
  put(root, "apps/site/package.json", '{\n  "name": "@airdesign/site",\n  "private": true\n}\n')
  put(root, "CONTRIBUTING.md", "# Contributing\n\nRun the checks.\n")
  put(root, "apps/web/src/icons/LICENSE", "ISC License\n")
  put(root, "tooling/assets/icon-packs/sources.yml", "k8s:\n  version: icons\n  terms: Apache-2.0\n")
  put(root, "apps/api/logos/sources.json", '{ "sources": { "logos": { "version": "1", "licence": "CC0-1.0" } } }\n')
  fs.writeFileSync(
    path.join(root, "apps/api/logos/logo-set.json.gz"),
    gzipSync(JSON.stringify({ made: "2026-12-04", brands: [{ name: "A" }, { name: "B" }] })),
  )
  put(root, "apps/web/src/example-mark.svg", '<svg viewBox="0 0 24 24"><path d="M1 1h2"/></svg>\n')
  put(root, "apps/web/public/favicon-art.svg", '<svg viewBox="0 0 24 24"><path d="M1 1h2"/></svg>\n')
  put(
    root,
    "packages/taste/files/air-mode/SKILL.md",
    '---\nname: air-mode\ndescription: "Start here."\n---\n\nRead kit.\n',
  )
  put(root, "packages/taste/files/playbooks/new-deck/SKILL.md", '---\nname: new-deck\ndescription: "New."\n---\n')
  put(root, "packages/taste/files/principles/plain-words/SKILL.md", '---\nname: plain-words\ndescription: "P."\n---\n')
  put(root, "packages/taste/files/procedures/kit/SKILL.md", '---\nname: kit\ndescription: "K."\n---\n\n{{jobs}}\n')
  put(root, "packages/taste/files/procedures/kit/notes.md", "A note.\n")
  put(root, "packages/taste/files/rules/one-accent/SKILL.md", '---\nname: one-accent\ndescription: "R."\n---\n')
  put(root, "packages/taste/files/cards/firm.md", "A card that must never ship in the plugin.\n")
  return root
}

const holderFault = /has no copyright holder yet/

test("a placeholder, an empty name or a bracketed name is not a holder", () => {
  assert.equal(holderNamed(placeholder), false)
  assert.equal(holderNamed(""), false)
  assert.equal(holderNamed("  "), false)
  assert.equal(holderNamed("<name of author>"), false)
  assert.equal(holderNamed(undefined), false)
  for (const standIn of ["TBD", "todo", "Name", "[holder]", "{holder}", "???", "XXX"])
    assert.equal(holderNamed(standIn), false)
  assert.equal(holderNamed("Example Studio Ltd"), true)
})

test("with no LICENSE at the root both steps pass, so they never fail a pull request on main", () => {
  const root = repo({ licence: false })
  assert.deepEqual(licenceFaults(root), [])
  assert.deepEqual(answerFaults(root), [])
})

test("once LICENSE is there, the answers step fails until the holder is named and the trademark note is answered", () => {
  const root = repo()
  writeLicence(root)
  assert.deepEqual(licenceFaults(root), [])
  const faults = answerFaults(root)
  assert.equal(faults.length, 3, faults.join("\n"))
  assert.match(faults[0], holderFault)
  assert.match(faults[1], /TRADEMARK\.md is a draft/)
  assert.match(faults[2], /public history/)
  assert.match(fs.readFileSync(path.join(root, "NOTICE"), "utf8"), /<COPYRIGHT HOLDER>/)
  setConfig(root, ["holder=Example Studio Ltd", "trademark=yes", "history=kept"])
  assert.deepEqual([...licenceFaults(root), ...answerFaults(root)], [])
  for (const file of ["NOTICE", "plugins/airdesign/LICENSE", "TRADEMARK.md"]) {
    const text = fs.readFileSync(path.join(root, file), "utf8")
    assert.match(text, /Example Studio Ltd/, file)
    assert.doesNotMatch(text, /<COPYRIGHT HOLDER>|Draft:/, file)
  }
})

test("editing one written file by hand, or the LICENSE text by one byte, is refused", () => {
  const root = repo({ settings: config({ holder: "Example Studio Ltd", trademark: "yes" }) })
  writeLicence(root)
  fs.appendFileSync(path.join(root, "NOTICE"), "x")
  assert.match(licenceFaults(root).join("\n"), /NOTICE is not what pnpm regen --only licence writes/)
  writeLicence(root)
  const bytes = Buffer.from(agpl)
  bytes[100] = bytes[100] === 0x20 ? 0x21 : 0x20
  fs.writeFileSync(path.join(root, "LICENSE"), bytes)
  assert.match(licenceFaults(root).join("\n"), /LICENSE differs from the FSF's AGPL-3\.0 text/)
})

test("every manifest names its licence, MIT inside an MIT folder and both for a folder that holds one", () => {
  const settings = config({ mit: ["plugins/airdesign", "tooling/kit"] })
  assert.equal(manifestLicence(settings, "packages/doom/package.json"), "AGPL-3.0-only")
  assert.equal(manifestLicence(settings, "tooling/kit/package.json"), "MIT")
  assert.equal(manifestLicence(settings, "package.json"), "AGPL-3.0-only AND MIT")
  const root = repo({ settings: config({ holder: "Example Studio Ltd", trademark: "yes" }) })
  writeLicence(root)
  put(root, "tooling/trial/package.json", '{\n  "name": "@airdesign/trial",\n  "private": true\n}\n')
  assert.match(licenceFaults(root).join("\n"), /tooling\/trial\/package\.json must say "license": "AGPL-3\.0-only"/)
  writeLicence(root)
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(root, "tooling/trial/package.json"), "utf8")).license,
    "AGPL-3.0-only",
  )
  assert.deepEqual(licenceFaults(root), [])
})

test("a licence field is put after the private, version or name line and replaced in place", () => {
  const text = '{\n  "name": "a",\n  "version": "1.0.0",\n  "private": true,\n  "type": "module"\n}\n'
  const added = withLicence(text, "MIT")
  assert.match(added, /"private": true,\n {2}"license": "MIT",\n {2}"type"/)
  assert.equal(withLicence(added, "AGPL-3.0-only"), added.replace('"MIT"', '"AGPL-3.0-only"'))
})

test("a file in an MIT folder that imports AGPL code is named, so the MIT folder never needs the product", () => {
  const settings = config({ mit: ["tooling/kit"] })
  const root = repo({ settings })
  put(root, "tooling/kit/a.mjs", 'import { x } from "@airdesign/doom"\nimport { y } from "./b.mjs"\n')
  put(root, "tooling/kit/b.mjs", 'const z = await import("../../packages/doom/src/index.ts")\n')
  put(root, "tooling/kit/c.mjs", 'import fs from "node:fs"\n')
  const faults = importFaults(root, settings)
  assert.equal(faults.length, 2, faults.join("\n"))
  assert.match(faults[0], /tooling\/kit\/a\.mjs imports @airdesign\/doom/)
  assert.match(faults[1], /tooling\/kit\/b\.mjs imports \.\.\/\.\.\/packages\/doom\/src\/index\.ts/)
})

test("a licence notice in the tree that NOTICE does not list is refused, and so is a listed file that is gone", () => {
  const root = repo({ settings: config({ holder: "Example Studio Ltd", trademark: "yes" }) })
  writeLicence(root)
  put(root, "apps/api/fonts/Serif-OFL.txt", "SIL Open Font License\n")
  fs.rmSync(path.join(root, "apps/web/src/icons/LICENSE"))
  const faults = licenceFaults(root).join("\n")
  assert.match(faults, /apps\/api\/fonts\/Serif-OFL\.txt is a licence notice that/)
  assert.match(faults, /lists apps\/web\/src\/icons\/LICENSE, which is missing/)
})

test("the skills plugin holds the guides, flat and filled, with no other taste file and no stale file", () => {
  const root = repo({ settings: config({ holder: "Example Studio Ltd", trademark: "yes" }) })
  writeLicence(root)
  const files = execFileSync("git", ["ls-files", "--others", "plugins", ".claude-plugin"], {
    cwd: root,
    encoding: "utf8",
  })
    .trim()
    .split("\n")
    .sort()
  assert.deepEqual(files, [
    ".claude-plugin/marketplace.json",
    "plugins/airdesign/.claude-plugin/plugin.json",
    "plugins/airdesign/.mcp.json",
    "plugins/airdesign/LICENSE",
    "plugins/airdesign/README.md",
    "plugins/airdesign/skills/air-mode/SKILL.md",
    "plugins/airdesign/skills/kit/SKILL.md",
    "plugins/airdesign/skills/kit/notes.md",
    "plugins/airdesign/skills/new-deck/SKILL.md",
    "plugins/airdesign/skills/one-accent/SKILL.md",
    "plugins/airdesign/skills/plain-words/SKILL.md",
  ])
  const kit = fs.readFileSync(path.join(root, "plugins/airdesign/skills/kit/SKILL.md"), "utf8")
  assert.doesNotMatch(kit, /\{\{/)
  assert.match(kit, /airdesign_read_skill\(\{ name: "kit" \}\)/)
  assert.equal(
    JSON.parse(fs.readFileSync(path.join(root, "plugins/airdesign/.claude-plugin/plugin.json"))).version,
    "0.0.1",
  )
  put(root, "plugins/airdesign/skills/old/SKILL.md", "gone\n")
  assert.match(licenceFaults(root).join("\n"), /plugins\/airdesign\/skills\/old\/SKILL\.md is not what/)
  writeLicence(root)
  assert.equal(fs.existsSync(path.join(root, "plugins/airdesign/skills/old/SKILL.md")), false)
})

test("the contribution terms paragraph follows the switch, and no trademark note is written when the owner says no", () => {
  const root = repo({ settings: config({ holder: "Example Studio Ltd", trademark: "no" }) })
  writeLicence(root)
  const contributing = () => fs.readFileSync(path.join(root, "CONTRIBUTING.md"), "utf8")
  assert.match(contributing(), /## Contribution terms\n\nA contribution is licensed under the licence of the folder/)
  assert.equal(fs.existsSync(path.join(root, "TRADEMARK.md")), false)
  put(root, "README.md", "## Licence\n\nSee [TRADEMARK.md](TRADEMARK.md).\n")
  assert.match(licenceFaults(root).join("\n"), /README\.md is not what/)
  writeLicence(root)
  assert.doesNotMatch(fs.readFileSync(path.join(root, "README.md"), "utf8"), /TRADEMARK\.md/)
  put(root, "CLA.md", "The agreement.\n")
  setConfig(root, ["contributorTerms=on"])
  assert.match(contributing(), /## Contribution terms\n\nBefore your first pull request is merged/)
  assert.equal(contributing().match(/## Contribution terms/g).length, 1)
  assert.deepEqual(licenceFaults(root), [])
})

test("the holder's contact goes in NOTICE, TRADEMARK.md and README, and the MIT licence names the holder alone", () => {
  const root = repo({
    settings: config({
      holder: "Example Studio Ltd",
      contact: "licence@example.com",
      trademark: "yes",
      history: "kept",
    }),
  })
  put(root, "README.md", "## Licence\n\nAGPL.\n")
  writeLicence(root)
  const text = (file) => fs.readFileSync(path.join(root, file), "utf8")
  assert.match(text("NOTICE"), /^Copyright \(c\) 2026 Example Studio Ltd <licence@example\.com>$/m)
  assert.match(text("TRADEMARK.md"), /write to Example Studio Ltd at licence@example\.com/)
  assert.match(text("plugins/airdesign/LICENSE"), /^Copyright \(c\) 2026 Example Studio Ltd$/m)
  assert.match(text("README.md"), /write to Example Studio Ltd at licence@example\.com\.\n$/)
  assert.deepEqual(licenceFaults(root), [])
})

test("switching contributor terms on writes CLA.md naming the holder, and off takes it away", () => {
  const root = repo({ settings: config({ holder: "Example Studio Ltd", trademark: "yes", history: "kept" }) })
  setConfig(root, ["contributorTerms=on"])
  assert.match(fs.readFileSync(path.join(root, "CLA.md"), "utf8"), /between you and Example Studio Ltd/)
  assert.deepEqual(licenceFaults(root), [])
  setConfig(root, ["contributorTerms=off"])
  assert.equal(fs.existsSync(path.join(root, "CLA.md")), false)
})

const holderOf = "Example Studio Ltd"
const answered = () => config({ holder: holderOf, contact: "licence@example.com", trademark: "yes", history: "kept" })

test("other companies' marks and the logo set are written out of both grants, in NOTICE and in the README", () => {
  const root = repo({ settings: answered() })
  put(root, "README.md", "# AirDesign\n\n## Contributing\n\nSee CONTRIBUTING.md.\n")
  writeLicence(root)
  const notice = fs.readFileSync(path.join(root, "NOTICE"), "utf8")
  assert.match(notice, /marks in this repository are not under AGPL-3\.0 or MIT/)
  assert.match(notice, /^- The Example mark, owned by Example Inc: apps\/web\/src\/example-mark\.svg\.$/m)
  assert.match(notice, /logo-set\.json\.gz holds the logos of 2 brands\. They are not under AGPL-3\.0 or MIT/)
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8")
  assert.match(
    readme,
    /## Licence\n\nAirDesign is open source[\s\S]*are under neither licence[\s\S]*\n\n## Contributing/,
  )
})

test("NOTICE names every logo picture the tests hold among the files with other companies' marks", () => {
  const root = repo({ settings: answered() })
  put(root, "tests/browser/fixtures/logo-react.png", "png")
  put(root, "tests/browser/fixtures/logo-vite.png", "png")
  put(root, "tests/browser/fixtures/harbour.jpg", "jpg")
  writeLicence(root)
  const notice = fs.readFileSync(path.join(root, "NOTICE"), "utf8")
  const marks = notice.slice(notice.indexOf("These files hold them:"), notice.indexOf("Third-party material"))
  assert.match(
    marks,
    /^- Logos of other projects and companies, used only by tests: tests\/browser\/fixtures\/logo-react\.png, tests\/browser\/fixtures\/logo-vite\.png\. Each one's owner, source and terms are in tests\/browser\/fixtures\/sample-pictures\.json\.$/m,
  )
  assert.doesNotMatch(marks, /harbour/)
})

test("drawn artwork that licence.json does not place fails the check, whether an SVG file or path data in code", () => {
  const root = repo({ settings: answered() })
  writeLicence(root)
  assert.deepEqual(licenceFaults(root), [])
  put(root, "apps/web/src/new-agent-art.svg", '<svg viewBox="0 0 24 24"><path d="M1 1h2"/></svg>\n')
  put(root, "apps/site/src/brand.ts", `export const mark = "M1.5,2 L3,4 C5,6 7,8 9,10 ${"L1,2 ".repeat(40)}Z"\n`)
  const faults = licenceFaults(root).join("\n")
  assert.match(faults, /apps\/web\/src\/new-agent-art\.svg holds drawn artwork or shape tables that/)
  assert.match(faults, /apps\/site\/src\/brand\.ts holds drawn artwork or shape tables that/)
})

test("every place that repeats the holder is rewritten by the tool, and a hand edit to any of them fails", () => {
  const root = repo({ settings: answered() })
  put(root, "README.md", "# AirDesign\n\n## Contributing\n\nSee CONTRIBUTING.md.\n")
  setConfig(root, ["contributorTerms=on"])
  const repeats = ["README.md", "NOTICE", "TRADEMARK.md", "CLA.md", "plugins/airdesign/LICENSE"]
  for (const file of repeats) {
    const target = path.join(root, file)
    fs.writeFileSync(target, fs.readFileSync(target, "utf8").replaceAll(holderOf, "Somebody Else"))
    assert.match(licenceFaults(root).join("\n"), new RegExp(`${file.replace(".", "\\.")} is not what`), file)
    writeLicence(root)
  }
  setConfig(root, ["holder=Ann Example"])
  for (const file of repeats) {
    const text = fs.readFileSync(path.join(root, file), "utf8")
    assert.match(text, /Ann Example/, file)
    assert.doesNotMatch(text, new RegExp(holderOf), file)
  }
  assert.deepEqual(licenceFaults(root), [])
})

test("artwork we call ours needs a one-line reason", () => {
  const settings = answered()
  settings.ownArtwork = [{ file: "apps/web/public/favicon-art.svg", reason: " " }]
  const root = repo({ settings })
  writeLicence(root)
  assert.match(licenceFaults(root).join("\n"), /calls apps\/web\/public\/favicon-art\.svg ours with no reason/)
})

test("a file in apps, packages, plugins or tooling carrying a known icon's path must sit under that icon set", () => {
  const root = repo({ settings: answered() })
  writeLicence(root)
  put(root, "tooling/demo/capture.html", '<path d="M4.04 4.69a.5.5 0 0 1 .65-.65l16 6.5a.5.5 0 0 1-.06.95z"/>\n')
  assert.match(licenceFaults(root).join("\n"), /tooling\/demo\/capture\.html holds a path from Icons; list it under/)
})

test("shape formula tables are drawn material too, and an undeclared one fails", () => {
  const root = repo({ settings: answered() })
  writeLicence(root)
  put(
    root,
    "packages/doom/src/layout/preset-extra.ts",
    'export const t = { guides: ["x1 */ w a 200000", "x2 +- l x1 0", "a pin 0 adj 100000"] }\n',
  )
  put(root, "plugins/airdesign/skills/kit/notes.md", "Clevis pin 1 and Lever pin 2.\n")
  const faults = licenceFaults(root).join("\n")
  assert.match(faults, /packages\/doom\/src\/layout\/preset-extra\.ts holds drawn artwork or shape tables/)
  assert.doesNotMatch(faults, /notes\.md holds/)
})

test("set legal.<value> fills one legal value for the site's legal pages, an empty value unsets it, and a bracket is refused", () => {
  const root = repo({ settings: answered() })
  writeLicence(root)
  for (const key of legalKeys) {
    setConfig(root, [`legal.${key}=Example ${key}`])
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, configFile), "utf8")).legal[key], `Example ${key}`)
    setConfig(root, [`legal.${key}=`])
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, configFile), "utf8")).legal[key], "")
  }
  assert.throws(() => setConfig(root, ["legal.courts=[courts]"]), /a legal value is the owner's own words/)
  assert.throws(() => setConfig(root, ["legal.address=1 Road\nCity"]), /on one line/)
  assert.throws(() => setConfig(root, ["legal.nickname=Ann"]), /legal takes one of: legalName/)
  assert.deepEqual(licenceFaults(root), [])
})
