import { execFileSync, spawnSync } from "node:child_process"
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { doorFiles } from "../../../../tooling/regen/generators.mjs"
import {
  generatorSources,
  isDoorShaped,
  madeFiles,
  modesChangedIn,
  onlyRewrites,
  renamesIn,
  rewritten,
  touches,
  unexplained,
} from "./prove-touches.mjs"
import { fixtureGit } from "../../../../tooling/shared/fixture-git.mjs"

const globs = ["apps/web/.oxlintrc.json", "specs/*/covers.json", "scripts/*.mjs"]
const moves = [["apps/web/src/editor/editor-chrome.tsx", "apps/web/src/editor/slide-list/editor-chrome.tsx"]]
const lint = (key, count = 1) => `{\n  "baseline": {\n    "${key}": ${String(count)}\n  }\n}\n`

const gitRepoTimeout = 30_000

describe("a path rewrite outside the named packs", () => {
  it("rewrites a path written from the repo root or from the cited file's folder", () => {
    const text = 'see apps/web/src/editor/editor-chrome.tsx and "src/editor/editor-chrome.tsx"'
    expect(rewritten(text, "apps/web/.oxlintrc.json", moves)).toBe(
      'see apps/web/src/editor/slide-list/editor-chrome.tsx and "src/editor/slide-list/editor-chrome.tsx"',
    )
  })

  it("leaves a longer name that only starts with a moved path", () => {
    const text = '"src/editor/editor-chrome.tsx.snap" "src/editor/editor-chrome.tsxx"'
    expect(rewritten(text, "apps/web/.oxlintrc.json", moves)).toBe(text)
  })

  it("rewrites a path that ends a sentence, and leaves one that only starts a longer name", () => {
    expect(rewritten("Add it in apps/web/src/editor/editor-chrome.tsx.", "AGENTS.md", moves)).toBe(
      "Add it in apps/web/src/editor/slide-list/editor-chrome.tsx.",
    )
    const longer = "apps/web/src/editor/editor-chrome.tsx.snap apps/web/src/editor/editor-chrome.tsx./x"
    expect(rewritten(longer, "AGENTS.md", moves)).toBe(longer)
  })

  it("explains a cited file whose every change is a moved path", () => {
    const file = "apps/web/.oxlintrc.json"
    const base = lint("src/editor/editor-chrome.tsx")
    const head = lint("src/editor/slide-list/editor-chrome.tsx")
    expect(onlyRewrites({ file, base, head, moves, globs })).toBeUndefined()
  })

  it("does not explain a rewrite that also raises a count", () => {
    const file = "apps/web/.oxlintrc.json"
    const base = lint("src/editor/editor-chrome.tsx")
    const head = lint("src/editor/slide-list/editor-chrome.tsx", 2)
    expect(onlyRewrites({ file, base, head, moves, globs })).toBe(`${file} changes more than the moved paths`)
  })

  it("does not explain a rewrite to a path the diff did not move", () => {
    const file = "apps/web/.oxlintrc.json"
    const base = lint("src/editor/editor-chrome.tsx")
    const head = lint("src/editor/grid/editor-chrome.tsx")
    expect(onlyRewrites({ file, base, head, moves, globs })).toBe(`${file} changes more than the moved paths`)
  })

  it("does not explain a pure rewrite in a file that is not cited", () => {
    const file = "apps/web/src/editor/editor.tsx"
    const base = 'import "./editor-chrome.tsx"\nconst at = "apps/web/src/editor/editor-chrome.tsx"\n'
    const head = 'import "./editor-chrome.tsx"\nconst at = "apps/web/src/editor/slide-list/editor-chrome.tsx"\n'
    expect(onlyRewrites({ file, base, head, moves, globs })).toBe(`${file} is not on packwerk.yml's cited list`)
  })

  it("does not explain a cited file the diff added or removed", () => {
    const file = "specs/edit/covers.json"
    expect(onlyRewrites({ file, base: undefined, head: "[]", moves, globs })).toBe(`${file} was added`)
    expect(onlyRewrites({ file, base: "[]", head: undefined, moves, globs })).toBe(`${file} was removed`)
  })

  it("reads mode changes from git's raw diff, not adds or removes", () => {
    const raw = [
      ":100644 100755 aaa bbb M",
      "x.mjs",
      ":100644 100644 aaa bbb M",
      "y.mjs",
      ":000000 100644 000 bbb A",
      "z.mjs",
      ":100644 120000 aaa bbb T",
      "w.mjs",
      "",
    ].join("\0")
    expect([...modesChangedIn(raw)]).toEqual(["x.mjs", "w.mjs"])
  })

  it("reads renames from git's name-status and skips every other row", () => {
    const listed = ["M", "a.ts", "R097", "b.ts", "c/b.ts", "C100", "d.ts", "e.ts", "A", "f.ts", ""].join("\0")
    expect(renamesIn(listed)).toEqual([["b.ts", "c/b.ts"]])
  })
})

describe("judging a real diff", { timeout: gitRepoTimeout }, () => {
  let repo
  afterEach(() => rmSync(repo, { recursive: true, force: true }))

  const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8", env: fixtureGit() }).trim()
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
    writeFileSync(path.join(repo, file), text)
  }
  const chrome = `export const chrome = ${JSON.stringify("x".repeat(200))}\n`

  const moved = (extra) => {
    repo = mkdtempSync(path.join(os.tmpdir(), "prove-cited-"))
    git("init", "-q", "-b", "main")
    git("config", "user.email", "t@t")
    git("config", "user.name", "t")
    write("packwerk.yml", 'cited:\n  - "apps/web/.oxlintrc.json"\n')
    write("apps/web/src/editor/editor-chrome.tsx", chrome)
    write("apps/web/.oxlintrc.json", lint("src/editor/editor-chrome.tsx"))
    write("scripts/other.mjs", "export const x = 1\n")
    git("add", "-A")
    git("commit", "-q", "-m", "base")
    const base = git("rev-parse", "HEAD")
    git("mv", "apps/web/src/editor/editor-chrome.tsx", "apps/web/src/editor/slide-list-chrome.tsx")
    write("apps/web/.oxlintrc.json", lint("src/editor/slide-list-chrome.tsx"))
    extra?.()
    git("add", "-A")
    git("commit", "-q", "-m", "move")
    return { repo, base }
  }

  it("passes the cited file a move rewrote", () => {
    const ctx = moved()
    expect(unexplained(ctx, ["apps/web/.oxlintrc.json"])).toEqual({
      explained: ["apps/web/.oxlintrc.json"],
      generated: [],
      followed: [],
      left: [],
    })
  })

  it("still fails a cited file with one more change, and any file that is not cited", () => {
    const ctx = moved(() => {
      write("apps/web/.oxlintrc.json", `${lint("src/editor/slide-list-chrome.tsx")}\n`)
      write("scripts/other.mjs", "export const x = 2\n")
    })
    expect(unexplained(ctx, ["apps/web/.oxlintrc.json", "scripts/other.mjs"])).toEqual({
      explained: [],
      generated: [],
      followed: [],
      left: [
        { file: "apps/web/.oxlintrc.json", why: "apps/web/.oxlintrc.json changes more than the moved paths" },
        {
          file: "scripts/other.mjs",
          why: "scripts/other.mjs is not on packwerk.yml's cited list, and changes more than imports that follow a moved file",
        },
      ],
    })
  })

  it("passes a test outside the packs whose only change is an import that follows the move", () => {
    const ctx = moved(() =>
      write("tests/chrome.test.ts", 'import { chrome } from "../apps/web/src/editor/slide-list-chrome.js"\n'),
    )
    git("checkout", "-q", "HEAD~1")
    write("tests/chrome.test.ts", 'import { chrome } from "../apps/web/src/editor/editor-chrome.js"\n')
    git("add", "-A")
    git("commit", "-q", "-m", "base with test")
    const base = git("rev-parse", "HEAD")
    git("mv", "apps/web/src/editor/editor-chrome.tsx", "apps/web/src/editor/slide-list-chrome.tsx")
    write("tests/chrome.test.ts", 'import { chrome } from "../apps/web/src/editor/slide-list-chrome.js"\n')
    git("add", "-A")
    git("commit", "-q", "-m", "move")
    expect(unexplained({ ...ctx, base }, ["tests/chrome.test.ts"])).toEqual({
      explained: [],
      generated: [],
      followed: ["tests/chrome.test.ts"],
      left: [],
    })
    write("tests/chrome.test.ts", 'import { chrome as c } from "../apps/web/src/editor/slide-list-chrome.js"\n')
    git("commit", "-q", "-am", "rename binding")
    expect(unexplained({ ...ctx, base }, ["tests/chrome.test.ts"]).left).toEqual([
      {
        file: "tests/chrome.test.ts",
        why: "tests/chrome.test.ts is not on packwerk.yml's cited list, and changes more than imports that follow a moved file",
      },
    ])
  })

  it("fails a cited file whose text is a pure rewrite but whose mode changed", () => {
    const ctx = moved(() => chmodSync(path.join(repo, "apps/web/.oxlintrc.json"), 0o755))
    expect(unexplained(ctx, ["apps/web/.oxlintrc.json"])).toEqual({
      explained: [],
      generated: [],
      followed: [],
      left: [{ file: "apps/web/.oxlintrc.json", why: "apps/web/.oxlintrc.json changes its file mode" }],
    })
  })
})

describe("a generated file outside the named packs", { timeout: gitRepoTimeout }, () => {
  let repo
  afterEach(() => rmSync(repo, { recursive: true, force: true }))

  const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8", env: fixtureGit() }).trim()
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
    writeFileSync(path.join(repo, file), text)
  }
  const page = "packages/taste/src/parts/list.ts"

  const regenerated = (extra) => {
    repo = mkdtempSync(path.join(os.tmpdir(), "prove-made-"))
    git("init", "-q", "-b", "main")
    git("config", "user.email", "t@t")
    git("config", "user.name", "t")
    write("packwerk.yml", "cited: []\n")
    write(page, "# Packs\n")
    write("docs/glossary.md", "# Words\n")
    git("add", "-A")
    git("commit", "-q", "-m", "base")
    const base = git("rev-parse", "HEAD")
    write(page, "# Packs\n\n- editor/deck-session\n")
    extra?.()
    git("add", "-A")
    git("commit", "-q", "-m", "move")
    return { repo, base }
  }
  const made = (fresh, more = {}) => ({ fresh, whole: new Set([page]), doors: new Set(), sources: new Set(), ...more })

  it("passes a generated file when regen --check is clean", () => {
    const ctx = regenerated()
    expect(unexplained(ctx, [page], made(true))).toEqual({ explained: [], generated: [page], followed: [], left: [] })
  })

  it("fails a generated file edited by hand or left stale, since regen --check then fails", () => {
    const ctx = regenerated()
    expect(unexplained(ctx, [page], made(false)).left).toEqual([
      { file: page, why: `${page} is generated, and regen --check did not pass` },
    ])
  })

  it("fails a file beside a generated one, and a file no generator in the table writes", () => {
    const ctx = regenerated(() => {
      write("docs/glossary.md", "# Words\n\nmore\n")
      write("docs/other.md", "# Other\n")
    })
    expect(unexplained(ctx, ["docs/glossary.md", "docs/other.md"], made(true)).left).toEqual([
      { file: "docs/glossary.md", why: "docs/glossary.md is not on packwerk.yml's cited list" },
      { file: "docs/other.md", why: "docs/other.md is not on packwerk.yml's cited list" },
    ])
  })

  it("fails a generated file whose mode changed, even when its text is fresh", () => {
    const ctx = regenerated(() => chmodSync(path.join(repo, page), 0o755))
    expect(unexplained(ctx, [page], made(true)).left).toEqual([{ file: page, why: `${page} changes its file mode` }])
  })

  it("fails a generated file the change removed", () => {
    const ctx = regenerated(() => rmSync(path.join(repo, page)))
    expect(unexplained(ctx, [page], made(true)).left).toEqual([{ file: page, why: `${page} was removed` }])
  })
})

describe("a generated file whose generator or shape this change also touched", { timeout: gitRepoTimeout }, () => {
  let repo
  afterEach(() => rmSync(repo, { recursive: true, force: true }))

  const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8", env: fixtureGit() }).trim()
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
    writeFileSync(path.join(repo, file), text)
  }
  const door = "packs/kit/index.ts"
  const lines = 'export { a } from "./a.js"\nexport { type B, b } from "./b.js"\n'

  const changed = (change) => {
    repo = mkdtempSync(path.join(os.tmpdir(), "prove-generator-"))
    git("init", "-q", "-b", "main")
    git("config", "user.email", "t@t")
    git("config", "user.name", "t")
    write("packwerk.yml", "cited: []\n")
    write("tools/gen.mjs", 'export const page = "packages/taste/src/parts/list.ts"\n')
    write("packages/taste/src/parts/list.ts", "# Packs\n")
    write(door, lines)
    git("add", "-A")
    git("commit", "-q", "-m", "base")
    const base = git("rev-parse", "HEAD")
    write("packages/taste/src/parts/list.ts", "# Packs\n\n- kit\n")
    change()
    git("add", "-A")
    git("commit", "-q", "-m", "change")
    return { repo, base }
  }
  const made = {
    fresh: true,
    whole: new Set(["packages/taste/src/parts/list.ts", door]),
    doors: new Set([door]),
    sources: new Set(["tools/gen.mjs"]),
  }

  it("fails a fresh generated file when the same change edits its generator or patches a dependency", () => {
    const edited = changed(() =>
      write("tools/gen.mjs", 'export const page = "packages/taste/src/parts/list.ts"\nexport const loose = true\n'),
    )
    expect(unexplained(edited, ["packages/taste/src/parts/list.ts"], made).left).toEqual([
      {
        file: "packages/taste/src/parts/list.ts",
        why: "packages/taste/src/parts/list.ts is generated, and this change edits the generator in tools/gen.mjs",
      },
    ])
    rmSync(repo, { recursive: true, force: true })
    const patched = changed(() => write("patches/ts-packwerk.patch", "diff\n"))
    expect(unexplained(patched, ["packages/taste/src/parts/list.ts"], made).left[0]?.why).toBe(
      "packages/taste/src/parts/list.ts is generated, and this change edits the generator in patches/ts-packwerk.patch",
    )
  })

  it("passes a door with its lines reordered, and fails one with a comment or an import attribute", () => {
    const reordered = changed(() => write(door, lines.split("\n").toReversed().join("\n").slice(1) + "\n"))
    expect(unexplained(reordered, [door], made)).toEqual({ explained: [], generated: [door], followed: [], left: [] })
    for (const text of [
      `// @ts-nocheck\n${lines}`,
      `/// <reference types="node" />\n${lines}`,
      lines.replace('"./a.js"', '"./a.js" with { type: "json" }'),
      `${lines}export {}\n`,
    ]) {
      rmSync(repo, { recursive: true, force: true })
      const odd = changed(() => write(door, text))
      expect(unexplained(odd, [door], made).left).toEqual([
        { file: door, why: `${door} holds more than the re-export lines ts-packwerk writes` },
      ])
    }
  })
})

describe("what the box counts as generated in this repository", () => {
  const repoRoot = path.resolve(import.meta.dirname, "../../../..")

  it("asks regen only when a stray file is generated, and reads its verdict", async () => {
    let asked = 0
    const regen = async () => {
      asked += 1
      return { status: "PASS" }
    }
    const ctx = { repo: repoRoot, regen }
    expect((await madeFiles(ctx, ["docs/glossary.md"])).fresh).toBe(false)
    expect(asked).toBe(0)
    expect((await madeFiles(ctx, ["packages/taste/src/parts/list.ts"])).fresh).toBe(true)
    expect(asked).toBe(1)
    const failed = await madeFiles({ repo: repoRoot, regen: async () => ({ status: "FAIL" }) }, [
      "packages/taste/src/parts/list.ts",
    ])
    expect(failed.fresh).toBe(false)
  })

  it("reads regen's own code, the scripts it imports and the dependency files as the generator", () => {
    const sources = generatorSources(repoRoot)
    for (const file of [
      "tooling/regen/regen.mjs",
      "tooling/regen/engine.mjs",
      "tooling/regen/generators.mjs",
      "tooling/regen/taste-catalog.mjs",
      "tooling/boundaries/todo-ceiling.mjs",
      "package.json",
      "pnpm-lock.yaml",
    ])
      expect(sources.has(file), file).toBe(true)
  })

  it("finds main's doom door in the shape ts-packwerk writes", async () => {
    const { readFileSync } = await import("node:fs")
    expect(isDoorShaped(readFileSync(path.join(repoRoot, "packages/doom/src/index.ts"), "utf8"))).toBe(true)
  })

  it("counts the parts list and each door as generated, and not names.json, which keeps hand renames", async () => {
    const { whole } = await madeFiles({ repo: repoRoot }, [])
    expect(whole.has("packages/taste/src/parts/list.ts")).toBe(true)
    expect(whole.has("packages/doom/src/index.ts")).toBe(true)
    for (const file of doorFiles) expect(whole.has(file), file).toBe(true)
    expect(whole.has("packages/taste/files/blocks/names.json")).toBe(false)
    expect(whole.has("packwerk.yml")).toBe(false)
  })
})

describe("--base at a branch tip", { timeout: gitRepoTimeout }, () => {
  let repo
  afterEach(() => rmSync(repo, { recursive: true, force: true }))

  const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8", env: fixtureGit() }).trim()
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
    writeFileSync(path.join(repo, file), text)
  }
  const bin = path.resolve(import.meta.dirname, "../../../../node_modules/.bin/ts-packwerk")
  const exec = async ([, args]) => {
    const ran = spawnSync(bin, args.slice(3), { cwd: repo, encoding: "utf8" })
    return { status: ran.status, output: `${ran.stdout}${ran.stderr}` }
  }

  it("compares cited files with the fork, the same commit the changed files are listed from", async () => {
    repo = mkdtempSync(path.join(os.tmpdir(), "prove-fork-"))
    git("init", "-q", "-b", "main")
    git("config", "user.email", "t@t")
    git("config", "user.name", "t")
    write("packwerk.yml", 'include:\n  - "packs/**/*.ts"\ncited:\n  - "lint.json"\n')
    write("packs/a/pack.yml", "public: []\n")
    write("packs/a/chrome.ts", `export const chrome = ${JSON.stringify("x".repeat(200))}\n`)
    write("lint.json", lint("packs/a/chrome.ts"))
    git("add", "-A")
    git("commit", "-q", "-m", "base")
    git("switch", "-q", "-c", "move")
    git("mv", "packs/a/chrome.ts", "packs/a/chrome-bar.ts")
    write("lint.json", lint("packs/a/chrome-bar.ts"))
    git("commit", "-qam", "move")
    git("switch", "-q", "main")
    write("lint.json", lint("packs/a/chrome.ts", 3))
    git("commit", "-qam", "main moves on")
    git("switch", "-q", "move")
    const verdict = await touches({ repo, base: "main", packs: ["packs/a"], exec })
    expect(verdict).toEqual({ status: "PASS", evidence: "2 files in packs/a; path rewrites only in lint.json" })
  })
})
