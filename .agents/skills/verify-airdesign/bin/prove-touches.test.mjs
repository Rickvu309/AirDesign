import { execFileSync } from "node:child_process"
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { modesChangedIn, onlyRewrites, renamesIn, rewritten, unexplained } from "./prove-touches.mjs"

const globs = ["apps/web/.oxlintrc.json", "specs/*/covers.json", "scripts/*.mjs"]
const moves = [["apps/web/src/editor/editor-chrome.tsx", "apps/web/src/editor/slide-list/editor-chrome.tsx"]]
const lint = (key, count = 1) => `{\n  "baseline": {\n    "${key}": ${String(count)}\n  }\n}\n`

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

describe("judging a real diff", () => {
  let repo
  afterEach(() => rmSync(repo, { recursive: true, force: true }))

  const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim()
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
    expect(unexplained(ctx, ["apps/web/.oxlintrc.json"])).toEqual({ explained: ["apps/web/.oxlintrc.json"], left: [] })
  })

  it("still fails a cited file with one more change, and any file that is not cited", () => {
    const ctx = moved(() => {
      write("apps/web/.oxlintrc.json", `${lint("src/editor/slide-list-chrome.tsx")}\n`)
      write("scripts/other.mjs", "export const x = 2\n")
    })
    expect(unexplained(ctx, ["apps/web/.oxlintrc.json", "scripts/other.mjs"])).toEqual({
      explained: [],
      left: [
        { file: "apps/web/.oxlintrc.json", why: "apps/web/.oxlintrc.json changes more than the moved paths" },
        { file: "scripts/other.mjs", why: "scripts/other.mjs is not on packwerk.yml's cited list" },
      ],
    })
  })

  it("fails a cited file whose text is a pure rewrite but whose mode changed", () => {
    const ctx = moved(() => chmodSync(path.join(repo, "apps/web/.oxlintrc.json"), 0o755))
    expect(unexplained(ctx, ["apps/web/.oxlintrc.json"])).toEqual({
      explained: [],
      left: [{ file: "apps/web/.oxlintrc.json", why: "apps/web/.oxlintrc.json changes its file mode" }],
    })
  })
})
