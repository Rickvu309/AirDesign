import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { test } from "node:test"
import { config, put, repo } from "./fixtures/licence-repo.mjs"
import {
  answerFaults,
  configFile,
  holderNamed,
  legalKeys,
  licenceFaults,
  placeholder,
  setConfig,
  withLicence,
  writeLicence,
} from "./licence.mjs"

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

test("the answers step fails until the holder is named and the trademark note is answered", () => {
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
  for (const file of ["LICENSE", "NOTICE", "plugins/airdesign/LICENSE", "TRADEMARK.md"]) {
    const text = fs.readFileSync(path.join(root, file), "utf8")
    assert.match(text, /Example Studio Ltd/, file)
    assert.doesNotMatch(text, /<COPYRIGHT HOLDER>|Draft:/, file)
  }
})

test("editing one written file by hand, or LICENSE by one byte, is refused with the command that fixes it", () => {
  const root = repo({ settings: config({ holder: "Example Studio Ltd", trademark: "yes" }) })
  writeLicence(root)
  fs.appendFileSync(path.join(root, "NOTICE"), "x")
  assert.match(
    licenceFaults(root).join("\n"),
    /NOTICE is not what pnpm regen --only licence writes\. Fix it: pnpm regen/,
  )
  writeLicence(root)
  const bytes = fs.readFileSync(path.join(root, "LICENSE"))
  bytes[100] = bytes[100] === 0x20 ? 0x21 : 0x20
  fs.writeFileSync(path.join(root, "LICENSE"), bytes)
  assert.match(licenceFaults(root).join("\n"), /^LICENSE is not what pnpm regen --only licence writes/m)
  fs.rmSync(path.join(root, "LICENSE"))
  assert.match(licenceFaults(root).join("\n"), /^LICENSE is not what pnpm regen --only licence writes/m)
  writeLicence(root)
  assert.deepEqual(licenceFaults(root), [])
})

test("a licence field is put after the private, version or name line and replaced in place", () => {
  const text = '{\n  "name": "a",\n  "version": "1.0.0",\n  "private": true,\n  "type": "module"\n}\n'
  const added = withLicence(text, "MIT")
  assert.match(added, /"private": true,\n {2}"license": "MIT",\n {2}"type"/)
  assert.equal(withLicence(added, "ISC"), added.replace('"MIT"', '"ISC"'))
})

test("NOTICE includes the full text of a third-party notice when requested", () => {
  const settings = config()
  settings.thirdParty[0].notice = "apps/web/src/icons/LICENSE"
  const root = repo({ settings })
  put(root, settings.thirdParty[0].notice, "Copyright Example Company\nLicence conditions\n")
  writeLicence(root)
  assert.match(fs.readFileSync(path.join(root, "NOTICE"), "utf8"), /Copyright Example Company\nLicence conditions/)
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
  assert.match(
    contributing(),
    /## Contribution terms\n\nBy sending a change, you agree that it is under the MIT License/,
  )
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
  assert.match(notice, /marks in this repository are not under the MIT License/)
  assert.match(notice, /^- The Example mark, owned by Example Inc: apps\/web\/src\/example-mark\.svg\.$/m)
  assert.match(notice, /logo-set\.json\.gz holds the logos of 2 brands\. They are not under the MIT License/)
  assert.match(notice, /^- k8s, icons: Apache-2\.0$/m)
  assert.doesNotMatch(notice, /instead/)
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8")
  assert.match(
    readme,
    /## Licence\n\nAirDesign is open source under the \[MIT License\]\(LICENSE\)[\s\S]*are not under the MIT License[\s\S]*\n\n## Contributing/,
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
  const repeats = ["README.md", "LICENSE", "NOTICE", "TRADEMARK.md", "CLA.md", "plugins/airdesign/LICENSE"]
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

test("every picture in the tree needs a line saying what it shows, and one of another company's product names it", () => {
  const settings = answered()
  settings.pictures = [
    { file: "tests/browser/fixtures/clouds.jpg", shows: "white clouds on a pale sky" },
    { file: "tests/browser/fixtures/port.jpg", shows: "a ship", company: "Example Lines: its name on the hull" },
  ]
  const root = repo({ settings })
  put(root, "tests/browser/fixtures/clouds.jpg", "jpeg")
  put(root, "tests/browser/fixtures/port.jpg", "jpeg")
  put(root, "tests/browser/fixtures/logo-example.png", "png")
  writeLicence(root)
  assert.deepEqual(licenceFaults(root), [])
  assert.match(
    fs.readFileSync(path.join(root, "NOTICE"), "utf8"),
    /^- Photos used only by tests that show other companies' products or names, to be replaced with pictures that show none: tests\/browser\/fixtures\/port\.jpg \(Example Lines: its name on the hull\)\.$/m,
  )
  put(root, "docs/images/truck.png", "png")
  assert.match(
    licenceFaults(root).join("\n"),
    /docs\/images\/truck\.png is a picture that tooling\/licence\/licence\.json does not describe/,
  )
})

test("a picture's line must say what it shows and name the company it marks", () => {
  const settings = answered()
  settings.pictures = [
    { file: "tests/browser/fixtures/clouds.jpg", shows: " " },
    { file: "tests/browser/fixtures/port.jpg", shows: "a ship", company: "" },
    { file: "tests/browser/fixtures/gone.jpg", shows: "a field" },
    { file: "tests/browser/fixtures/filler.jpg", shows: "A picture." },
    { file: "tests/browser/fixtures/named.jpg", shows: "named.jpg" },
  ]
  const root = repo({ settings })
  put(root, "tests/browser/fixtures/clouds.jpg", "jpeg")
  put(root, "tests/browser/fixtures/port.jpg", "jpeg")
  put(root, "tests/browser/fixtures/filler.jpg", "jpeg")
  put(root, "tests/browser/fixtures/named.jpg", "jpeg")
  writeLicence(root)
  const faults = licenceFaults(root).join("\n")
  assert.match(faults, /lists the picture tests\/browser\/fixtures\/clouds\.jpg with no line saying what it shows/)
  assert.match(
    faults,
    /marks the picture tests\/browser\/fixtures\/port\.jpg as another company's with no company named/,
  )
  assert.match(faults, /describes the picture tests\/browser\/fixtures\/gone\.jpg, which is missing/)
  assert.match(faults, /lists the picture tests\/browser\/fixtures\/filler\.jpg with no line saying what it shows/)
  assert.match(faults, /lists the picture tests\/browser\/fixtures\/named\.jpg with no line saying what it shows/)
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
