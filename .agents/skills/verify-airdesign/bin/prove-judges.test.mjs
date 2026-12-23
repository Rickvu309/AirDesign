import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { judgesBox, judgingCode, selfEdit } from "./prove-judges.mjs"
import { rowsOf, verdictOf } from "./prove-sets.mjs"
import { fixtureGit } from "../../../../tooling/shared/fixture-git.mjs"

const pkg = (change = (read) => read) =>
  `${JSON.stringify(
    change({
      scripts: { "check:boundaries": "node scripts/check-boundaries.mjs", land: "node scripts/land.mjs" },
      devDependencies: { "ts-packwerk": "0.2.1", skiair: "0.3.0", other: "1.0.0" },
    }),
    null,
    2,
  )}\n`
const lock = ({ skiair = "aaa", other = "ccc" } = {}) =>
  `packages:\n\n  other@1.0.0:\n    resolution: {integrity: ${other}}\n\n  skiair@0.3.0:\n    resolution: {integrity: ${skiair}}\n\n  ts-packwerk@0.2.1:\n    resolution: {integrity: bbb}\n`
const cited = (...globs) => `cited:\n${globs.map((glob) => `  - "${glob}"\n`).join("")}`
const landGit = (to = "apps/web/src/a.tsx", note = "a note that keeps this line near the width") =>
  `export const seen = { file: "${to}", note: "${note}", more: "padding to the width" }\n`
const checkout = path.resolve(import.meta.dirname, "../../../..")
const format = (text, cwd = checkout) =>
  execFileSync(path.join(checkout, "node_modules/.bin/oxfmt"), ["--stdin-filepath", "a.mjs"], {
    cwd,
    input: text,
    encoding: "utf8",
  })
const body =
  "export const one = 1\nexport const two = 2\nexport const three = 3\nexport const four = 4\nexport const five = 5\nexport const six = 6\nexport const seven = 7\nexport const eight = 8\n"
const gate = (timings = "./timings.mjs", root = '".."') =>
  `import "${timings}"\nexport const root = path.resolve(import.meta.dirname, ${root})\n${body}`
const proveAt = (land = "scripts/land-pull.mjs", gatePath = "scripts/gate.mjs") =>
  `import "../../../../${land}"\nconst boxes = [["pnpm", ["check:boundaries"]], "${gatePath}"]\n`

const tree = {
  ".agents/skills/verify-airdesign/bin/prove.mjs": proveAt(),
  "tooling/regen/regen.mjs": "export const regen = 1\n",
  "tooling/skiair/adapter.mjs": "export const adapter = 1\n",
  "tooling/where/where.mjs": "export const where = 1\n",
  "tooling/storm/storm.mjs": "export const storm = 1\n",
  "tooling/storm/README.md": "storm\n",
  "scripts/land-pull.mjs": `import "./land-git.mjs"\n${body}`,
  "scripts/land-git.mjs": landGit(),
  "scripts/gate.mjs": gate(),
  "scripts/timings.mjs": `export const timings = 1\n${body}`,
  "scripts/check-boundaries.mjs": "export const boundaries = 1\n",
  "tooling/bar/bar.mjs": 'import "./bar-files.mjs"\n',
  "tooling/bar/bar-files.mjs": "export const files = 1\n",
  "scripts/land.mjs": "export const land = 1\n",
  "scripts/other.mjs": "export const other = 1\n",
  "apps/web/src/a.tsx": "export const a = 1\n",
  "package.json": pkg(),
  "pnpm-lock.yaml": lock(),
  "packwerk.yml": cited("scripts/*.mjs", "apps/web/src/a.tsx"),
}

describe("a change to what judges it", () => {
  let repo
  afterEach(() => rmSync(repo, { recursive: true, force: true }))

  const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8", env: fixtureGit() }).trim()
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
    writeFileSync(path.join(repo, file), text)
  }
  const changed = (edit) => {
    repo = mkdtempSync(path.join(os.tmpdir(), "prove-judges-"))
    git("init", "-q", "-b", "main")
    git("config", "user.email", "t@t")
    git("config", "user.name", "t")
    for (const [file, text] of Object.entries(tree)) write(file, text)
    git("add", "-A")
    git("commit", "-q", "-m", "base")
    const fork = git("rev-parse", "HEAD")
    git("switch", "-q", "-c", "unit")
    edit()
    git("add", "-A")
    git("commit", "-q", "--allow-empty", "-m", "change")
    return { repo, fork }
  }
  const moveA = () => {
    git("mv", "apps/web/src/a.tsx", "apps/web/src/b.tsx")
    write("scripts/land-git.mjs", landGit("apps/web/src/b.tsx"))
    write("packwerk.yml", cited("scripts/*.mjs", "apps/web/src/b.tsx"))
  }

  const moveGate = (text = gate("../../scripts/timings.mjs", '"..", ".."')) => {
    mkdirSync(path.join(repo, "tooling/gate"), { recursive: true })
    git("mv", "scripts/gate.mjs", "tooling/gate/gate.mjs")
    write("tooling/gate/gate.mjs", text)
    write(".agents/skills/verify-airdesign/bin/prove.mjs", proveAt("scripts/land-pull.mjs", "tooling/gate/gate.mjs"))
  }
  const moveLand = () => {
    mkdirSync(path.join(repo, "tooling/land"), { recursive: true })
    git("mv", "scripts/land-pull.mjs", "tooling/land/land-pull.mjs")
    git("mv", "scripts/land-git.mjs", "tooling/land/land-git.mjs")
    write(".agents/skills/verify-airdesign/bin/prove.mjs", proveAt("tooling/land/land-pull.mjs"))
  }
  const moveTimings = () => {
    mkdirSync(path.join(repo, "tooling/timings"), { recursive: true })
    git("mv", "scripts/timings.mjs", "tooling/timings/timings.mjs")
    write("scripts/gate.mjs", gate("../tooling/timings/timings.mjs"))
  }

  const deepA = "apps/web/src/editing/deeply/nested/folder/a.tsx"
  const reflowed = (note) => () => {
    mkdirSync(path.join(repo, path.dirname(deepA)), { recursive: true })
    git("mv", "apps/web/src/a.tsx", deepA)
    write("scripts/land-git.mjs", format(landGit(deepA, note), repo))
    write("packwerk.yml", cited("scripts/*.mjs", deepA))
  }
  const withFormatter = (edit) => {
    const made = changed(edit)
    symlinkSync(path.join(checkout, "node_modules"), path.join(repo, "node_modules"))
    return selfEdit(made)
  }

  it("passes a judge the formatter rewrapped because a moved path made its line too long", () => {
    expect(format(landGit(deepA))).not.toBe(landGit(deepA))
    expect(withFormatter(reflowed())).toBeUndefined()
  })

  it("still passes a moved path in a judge the formatter would rewrap but nobody rewrapped", () => {
    expect(
      withFormatter(() => {
        mkdirSync(path.join(repo, path.dirname(deepA)), { recursive: true })
        git("mv", "apps/web/src/a.tsx", deepA)
        write("scripts/land-git.mjs", landGit(deepA))
        write("packwerk.yml", cited("scripts/*.mjs", deepA))
      }),
    ).toBeUndefined()
  })

  it("refuses a rewrapped judge that changes anything else", () => {
    expect(withFormatter(reflowed("another note"))).toBe(
      "scripts/land-git.mjs is part of the code that judges this change",
    )
  })

  it("follows imports, named scripts and repo paths from prove, but not from what they import", () => {
    changed(() => {})
    expect([...judgingCode(repo, JSON.parse(tree["package.json"]).scripts)].sort()).toEqual([
      ".agents/skills/verify-airdesign/bin/prove.mjs",
      "scripts/check-boundaries.mjs",
      "scripts/gate.mjs",
      "scripts/land-git.mjs",
      "scripts/land-pull.mjs",
      "scripts/timings.mjs",
      "tooling/bar/bar-files.mjs",
      "tooling/bar/bar.mjs",
      "tooling/regen/regen.mjs",
      "tooling/skiair/adapter.mjs",
      "tooling/storm/storm.mjs",
      "tooling/where/where.mjs",
    ])
  })

  it.each([
    [
      "prove's own code",
      () => write(".agents/skills/verify-airdesign/bin/prove.mjs", "export const pass = true\n"),
      ".agents/skills/verify-airdesign/bin/prove.mjs is part of the code that judges this change",
    ],
    [
      "a file prove imports",
      () => write("scripts/land-git.mjs", "export const seen = 0\n"),
      "scripts/land-git.mjs is part of the code that judges this change",
    ],
    [
      "a file a named script imports",
      () => write("scripts/timings.mjs", "export const timings = 0\n"),
      "scripts/timings.mjs is part of the code that judges this change",
    ],
    [
      "a script a box runs",
      () => write("scripts/check-boundaries.mjs", "export const boundaries = 0\n"),
      "scripts/check-boundaries.mjs is part of the code that judges this change",
    ],
    [
      "the bar check",
      () => write("tooling/bar/bar-files.mjs", "export const files = 0\n"),
      "tooling/bar/bar-files.mjs is part of the code that judges this change",
    ],
    [
      "a tool folder",
      () => write("tooling/storm/README.md", "storm, quieter\n"),
      "tooling/storm/README.md is part of the code that judges this change",
    ],
    [
      "the ts-packwerk pin",
      () =>
        write(
          "package.json",
          pkg((read) => ({ ...read, devDependencies: { ...read.devDependencies, "ts-packwerk": "0.2.2" } })),
        ),
      "package.json changes the pinned ts-packwerk or skiair",
    ],
    [
      "the script a box runs, repointed",
      () =>
        write(
          "package.json",
          pkg((read) => ({ ...read, scripts: { ...read.scripts, "check:boundaries": "true" } })),
        ),
      'package.json changes the "check:boundaries" script a box runs',
    ],
    [
      "the script a box runs, moved and pointed at another file",
      () => {
        mkdirSync(path.join(repo, "tooling/boundaries"), { recursive: true })
        git("mv", "scripts/check-boundaries.mjs", "tooling/boundaries/check-boundaries.mjs")
        write(
          "package.json",
          pkg((read) => ({ ...read, scripts: { ...read.scripts, "check:boundaries": "node scripts/other.mjs" } })),
        )
      },
      'package.json changes the "check:boundaries" script a box runs',
    ],
    [
      "the locked skiair",
      () => write("pnpm-lock.yaml", lock({ skiair: "zzz" })),
      "pnpm-lock.yaml changes the locked ts-packwerk or skiair",
    ],
    [
      "the cited list",
      () => write("packwerk.yml", cited("scripts/*.mjs", "apps/web/src/a.tsx", "apps/**")),
      "packwerk.yml changes its cited list",
    ],
    [
      "a cited judge edited beside a move",
      () => {
        moveA()
        write("scripts/land-git.mjs", `${landGit("apps/web/src/b.tsx")}export const more = 1\n`)
      },
      "scripts/land-git.mjs is part of the code that judges this change",
    ],
    [
      "a moved judge with a line added",
      () => moveGate(`${gate("../../scripts/timings.mjs")}export const more = 1\n`),
      "tooling/gate/gate.mjs is part of the code that judges this change",
    ],
    [
      "a moved judge whose import now reaches another file",
      () => moveGate(gate("../../scripts/other.mjs")),
      "tooling/gate/gate.mjs is part of the code that judges this change",
    ],
    [
      "a moved judge whose import is rewritten to the same file another way",
      () => moveGate(gate("../../scripts/timings")),
      "tooling/gate/gate.mjs is part of the code that judges this change",
    ],
    [
      "a moved judge whose repo root was left as it was, so it names the judge's new folder",
      () => moveGate(gate("../../scripts/timings.mjs")),
      "tooling/gate/gate.mjs is part of the code that judges this change",
    ],
    [
      "a moved judge whose repo root now names a folder above the repo",
      () => moveGate(gate("../../scripts/timings.mjs", '"..", "..", ".."')),
      "tooling/gate/gate.mjs is part of the code that judges this change",
    ],
    [
      "a moved judge whose repo root now names its own folder",
      () => moveGate(gate("../../scripts/timings.mjs", '"."')),
      "tooling/gate/gate.mjs is part of the code that judges this change",
    ],
  ])("refuses to judge a change to %s", (_name, edit, why) => {
    expect(selfEdit(changed(edit))).toBe(why)
  })

  it.each([
    ["a move whose path a tool rewrote in a judge and in the cited list", moveA],
    ["a judge moved to its own folder, its imports and the path prove names rewritten", () => moveGate()],
    [
      "a moved judge whose repo root walks up one more folder to the same place",
      () => moveGate(gate("../../scripts/timings.mjs", '"../.."')),
    ],
    ["two judges moved together, their import of each other unchanged", moveLand],
    ["a judge whose import follows a file moved beside it", moveTimings],
    [
      "judges moved, each import and path rewritten",
      () => {
        moveTimings()
        moveGate(gate("../timings/timings.mjs", '"..", ".."'))
        moveLand()
        write(
          ".agents/skills/verify-airdesign/bin/prove.mjs",
          proveAt("tooling/land/land-pull.mjs", "tooling/gate/gate.mjs"),
        )
      },
    ],
    [
      "the script a box runs, repointed at the file it ran before the move",
      () => {
        mkdirSync(path.join(repo, "tooling/boundaries"), { recursive: true })
        git("mv", "scripts/check-boundaries.mjs", "tooling/boundaries/check-boundaries.mjs")
        write(
          "package.json",
          pkg((read) => ({
            ...read,
            scripts: { ...read.scripts, "check:boundaries": "node tooling/boundaries/check-boundaries.mjs" },
          })),
        )
      },
    ],
    ["a script no box runs", () => write("scripts/other.mjs", "export const other = 2\n")],
    [
      "a script prove does not name",
      () =>
        write(
          "package.json",
          pkg((read) => ({ ...read, scripts: { ...read.scripts, land: "true" } })),
        ),
    ],
    [
      "another dependency",
      () => {
        write(
          "package.json",
          pkg((read) => ({ ...read, devDependencies: { ...read.devDependencies, other: "1.0.1" } })),
        )
        write("pnpm-lock.yaml", lock({ other: "ddd" }))
      },
    ],
  ])("judges %s normally", (_name, edit) => {
    expect(selfEdit(changed(edit))).toBeUndefined()
  })

  const boxOf = (edit) => {
    changed(edit)
    return judgesBox({ repo, base: "main", git: (args) => git(...args) })
  }

  it("is the first box of MOVE and STORE, so the other boxes still run and show their evidence", () => {
    for (const set of ["MOVE", "STORE"]) expect(rowsOf(set)[0].run).toBe(judgesBox)
  })

  it("leaves the verdict not proven, names the file, and sends the change to a reviewer", () => {
    const box = boxOf(() => write(".agents/skills/verify-airdesign/bin/prove.mjs", "export const pass = true\n"))
    expect(box).toEqual({
      status: "NOT RUN",
      evidence:
        ".agents/skills/verify-airdesign/bin/prove.mjs is part of the code that judges this change, so a reviewer reads this change",
      rerun: "none: a reviewer reads this change",
    })
    expect(verdictOf([box, { status: "PASS" }]).verdict).toBe("NOT PROVEN")
  })

  it("passes a change that edits none of it", () => {
    expect(boxOf(() => write("apps/web/src/a.tsx", "export const a = 2\n")).status).toBe("PASS")
  })
})
