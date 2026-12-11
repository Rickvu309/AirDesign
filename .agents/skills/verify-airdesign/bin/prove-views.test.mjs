import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import {
  captureSides,
  cellOf,
  judgedStyles,
  rowOf,
  viewTitles,
  viewsScript,
  viewsTable,
  viewsVerdict,
} from "./prove-views.mjs"
import { viewNames } from "../views/views-journey.mjs"

const styles = ["neutral", "midnight"]
const picture = (file) => ({ picture: file })
const side = (key, styleViews, readExport = (_, file) => ({ valid: true, picture: file, why: "checked" })) => ({
  key,
  name: key === "before" ? "main 1234" : "head 5678",
  manifest: { styles: styleViews },
  readExport,
})
const drawnIn = (views) => ({ deck: "d", slide: "s", index: 2, views })

describe("what --views draws", () => {
  it("places a block, and copies a kit part when no block has that name", () => {
    const { label, script } = viewsScript("figure", { exists: () => false })
    expect(label).toBe("figure")
    expect(script).toContain('insert({ kind: "block", block: "figure", parent: s })')
    expect(script).toContain('copy({ from: "kit/figure", parent: s })')
  })

  it("sends a script file as it is", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "views-script-"))
    const file = path.join(dir, "slide.js")
    writeFileSync(file, 'insert({ kind: "slide" })')
    expect(viewsScript(file)).toEqual({ label: "slide.js", script: 'insert({ kind: "slide" })' })
  })

  it("refuses what is neither a name nor a file", () => {
    expect(() => viewsScript("not a name", { exists: () => false })).toThrow(
      /block or kit piece name, or a script file/,
    )
  })

  it("draws every style the head keeps a file for", () => {
    const listed = judgedStyles("/repo", "feature", (args) => {
      expect(args).toEqual(["ls-tree", "feature:packages/taste/files/procedures/choose-style/styles"])
      return "100644 blob a1\tneutral.json\n100644 blob b2\tmidnight.json\n100644 blob c3\tneutral.md\n"
    })
    expect(listed).toEqual(["midnight", "neutral"])
  })
})

describe("one row per view", () => {
  const same = [{ same: true }, { same: true }]

  it("says same when every style draws the same on main and head", () => {
    const before = styles.map((style) => picture(`/b/${style}.png`))
    const after = styles.map((style) => picture(`/a/${style}.png`))
    expect(rowOf("editor", styles, before, after, same)).toMatchObject({ failed: false, verdict: "same in 2 of 2" })
  })

  it("names each style that differs and by how much", () => {
    const row = rowOf(
      "grid",
      styles,
      [picture("a"), picture("b")],
      [picture("c"), picture("d")],
      [{ same: true }, { same: false, share: 0.042 }],
    )
    expect(row.verdict).toBe("differs in 1 of 2: midnight 4.2%")
  })

  it("fails a view that timed out on the head, with the reason, never a blank tile", () => {
    const before = side("before", { neutral: drawnIn({ present: { file: "/b.png" } }) })
    const after = side("after", { neutral: drawnIn({ present: { error: "present timed out after 90 s" } }) })
    const row = rowOf(
      "present",
      ["neutral"],
      [cellOf(before, "neutral", "present")],
      [cellOf(after, "neutral", "present")],
      [undefined],
    )
    expect(row).toMatchObject({ failed: true, verdict: "FAILED: head neutral: present timed out after 90 s" })
  })

  it("fails a PowerPoint the validator refuses on the head", () => {
    const refused = (_, file) => ({
      valid: false,
      why: "2 validator errors, first: Sch_UnexpectedElement",
      picture: file,
    })
    const before = side("before", { neutral: drawnIn({ pptx: { file: "/b.pptx" } }) })
    const after = side("after", { neutral: drawnIn({ pptx: { file: "/a.pptx" } }) }, refused)
    const row = rowOf(
      "pptx",
      ["neutral"],
      [cellOf(before, "neutral", "pptx")],
      [cellOf(after, "neutral", "pptx")],
      [{ same: true }],
    )
    expect(row.failed).toBe(true)
    expect(row.verdict).toContain("2 validator errors")
    expect(row.valid).toBe("INVALID on head")
  })

  it("marks main new when main refuses a block the head has", () => {
    const before = side("before", { neutral: { deck: "d", refused: '"unknown block figure"' } })
    const after = side("after", { neutral: drawnIn({ editor: { file: "/a.png" } }) })
    const row = rowOf(
      "editor",
      ["neutral"],
      [cellOf(before, "neutral", "editor")],
      [cellOf(after, "neutral", "editor")],
      [undefined],
    )
    expect(row).toMatchObject({ failed: false, verdict: "new on head in 1 styles" })
  })

  it("names the styles that are new on head beside the ones it compared", () => {
    const before = side("before", {
      neutral: drawnIn({ editor: { file: "/b.png" } }),
      house: { refused: 'createDeck house: "field"' },
    })
    const after = side("after", {
      neutral: drawnIn({ editor: { file: "/a.png" } }),
      house: drawnIn({ editor: { file: "/h.png" } }),
    })
    const names = ["neutral", "house"]
    const row = rowOf(
      "editor",
      names,
      names.map((style) => cellOf(before, style, "editor")),
      names.map((style) => cellOf(after, style, "editor")),
      [{ same: false, share: 0.5 }, undefined],
    )
    expect(row.verdict).toBe("differs in 1 of 1: neutral 50.0%; new on head: house")
  })

  it("fails every view of a side whose stack did not start, says why once, and draws no export", () => {
    const after = {
      key: "after",
      name: "head 5678",
      error: "head 5678 stack did not start: build failed\nsrc/server.ts(529,14): error TS2322",
    }
    const before = side("before", {
      neutral: drawnIn({ pdf: { file: "/b.pdf" } }),
      midnight: drawnIn({ pdf: { file: "/m.pdf" } }),
    })
    const cells = (from) => styles.map((style) => cellOf(from, style, "pdf"))
    const cause = "head 5678 stack did not start: build failed | src/server.ts(529,14): error TS2322"
    expect(cellOf(after, "neutral", "pdf")).toEqual({ error: cause, side: true })
    const row = rowOf("pdf", ["neutral", "midnight"], cells(before), cells(after), [undefined, undefined])
    expect(row).toMatchObject({ failed: true, valid: "not drawn", verdict: `FAILED: ${cause}` })
    const rows = Object.keys(viewTitles).map((view) => ({ ...row, view }))
    expect(viewsVerdict(rows, "/s.png").evidence).toBe(
      `painted 20 of 40 pictures in 10 of 10 views; 10 views FAILED: ${cause}; sheet /s.png`,
    )
  })
})

describe("the views box", () => {
  const row = (view, extra) => ({
    view,
    title: view,
    failed: false,
    painted: 2,
    expected: 2,
    differs: 0,
    fresh: 0,
    verdict: "same in 1 of 1",
    mainInvalid: [],
    ...extra,
  })
  const every = (extras = {}) => Object.keys(viewTitles).map((view) => row(view, extras[view]))

  it("fails when any view failed and names it", () => {
    const verdict = viewsVerdict(
      every({ server: { failed: true, painted: 1, verdict: "FAILED: head neutral: no picture" } }),
      "/s.png",
    )
    expect(verdict).toEqual({
      status: "FAIL",
      evidence: "painted 19 of 20 pictures in 10 of 10 views; server FAILED: head neutral: no picture; sheet /s.png",
    })
  })

  it("says the views that differ when a style is also new on head", () => {
    const verdict = viewsVerdict(
      every({ editor: { differs: 1, fresh: 1, expected: 1, painted: 1 }, pdf: { fresh: 1, expected: 1, painted: 1 } }),
      "/s.png",
    )
    expect(verdict.evidence).toBe(
      "painted 18 of 18 pictures in 10 of 10 views, exports valid, differ from main: editor 1; sheet /s.png",
    )
  })

  it("passes and lists the views that differ", () => {
    const verdict = viewsVerdict(every({ editor: { differs: 2 } }), "/s.png")
    expect(verdict).toEqual({
      status: "PASS",
      evidence: "painted 20 of 20 pictures in 10 of 10 views, exports valid, differ from main: editor 2; sheet /s.png",
    })
  })

  it("fails a view with no row, even when every row it has passed", () => {
    const verdict = viewsVerdict(
      every().filter((each) => each.view !== "guest"),
      "/s.png",
    )
    expect(verdict).toEqual({
      status: "FAIL",
      evidence: "painted 18 of 18 pictures in 9 of 10 views; no row for guest; sheet /s.png",
    })
  })

  it("fails a view the journey dropped, counted against the pictures expected", () => {
    const views = Object.fromEntries(
      Object.keys(viewTitles)
        .filter((view) => view !== "guest")
        .map((view) => [view, { file: `/${view}.png` }]),
    )
    const exported = (_, file) => ({ valid: true, picture: file, why: "checked" })
    const before = side("before", { neutral: drawnIn(views) }, exported)
    const after = side("after", { neutral: drawnIn(views) }, exported)
    const rows = Object.keys(viewTitles).map((view) =>
      rowOf(view, ["neutral"], [cellOf(before, "neutral", view)], [cellOf(after, "neutral", view)], [{ same: true }]),
    )
    expect(viewsVerdict(rows, "/s.png")).toEqual({
      status: "FAIL",
      evidence:
        "painted 18 of 20 pictures in 10 of 10 views; guest FAILED: main neutral: guest was not reached and 1 more; sheet /s.png",
    })
  })

  it("expects every view the journey draws", () => {
    expect(Object.keys(viewTitles)).toEqual(viewNames)
  })

  it("prints one markdown row per view with its export check", () => {
    const table = viewsTable([row("pdf", { title: "PDF export", valid: "valid on head (1 page)" })], ["neutral"])
    expect(table.at(-1)).toBe("| PDF export | same in 1 of 1 | valid on head (1 page) |")
  })
})

describe("both sides", () => {
  it("turns a stack that does not start into a failed side and draws nothing on it", async () => {
    const out = mkdtempSync(path.join(os.tmpdir(), "views-sides-"))
    mkdirSync(path.join(out, "x"), { recursive: true })
    const said = []
    const drawn = await captureSides({
      repo: process.cwd(),
      sides: [{ key: "before", name: "main 1234", ref: "HEAD" }],
      spec: { script: "", styles: ["neutral"], limitSeconds: 1 },
      out,
      tree: async () => {
        throw new Error("launch at /tree failed: build failed")
      },
      say: (line) => said.push(line),
    })
    expect(drawn).toEqual([
      expect.objectContaining({ error: "main 1234 stack did not start: launch at /tree failed: build failed" }),
    ])
    expect(said.some((line) => line.startsWith("views: drew"))).toBe(false)
  })
})
