import { describe, expect, it } from "vitest"
import { followsMoves, resolvedRelatives, resolverAt } from "./prove-imports.mjs"

const old = "apps/web/src/editor/grid-view.tsx"
const now = "apps/web/src/editor/grid/grid-view.tsx"
const moves = [[old, now]]
const shared = [
  "apps/web/src/editor/editor.tsx",
  "apps/web/src/decks/deck.ts",
  "tests/browser/helpers/editor/grid/grid-view.ts",
  "tests/browser/helpers/editor/grid-view.ts",
]
const configs = {
  "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./apps/web/src/*"] } } }),
  "apps/web/tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./src/*"] } } }),
}
const resolver = (files, extra = {}) => {
  const texts = { ...configs, ...extra }
  return resolverAt(new Set([...files, ...shared, ...Object.keys(texts)]), (file) => texts[file])
}
const resolveBase = resolver([old])
const resolveHead = resolver([now])
const judge = (file, base, head, heads = resolveHead) =>
  followsMoves({ file, base, head, moves, resolveBase, resolveHead: heads })
const spec = "tests/browser/grid.spec.ts"
const parity = "apps/web/src/agent-parity.test.ts"
const rest = '\ntest("grid", () => GridView)\n'
const fails = "changes more than imports that follow a moved file"

describe("a file outside the named packs whose imports follow a move", () => {
  it("passes a relative import rewritten to the moved file's new path", () => {
    expect(
      judge(
        spec,
        `import { GridView } from "../../apps/web/src/editor/grid-view.js"${rest}`,
        `import { GridView } from "../../apps/web/src/editor/grid/grid-view.js"${rest}`,
      ),
    ).toBeUndefined()
  })

  it("passes an alias import rewritten under the file's own tsconfig, and a vi.mock path", () => {
    const base = `import { GridView } from "@/editor/grid-view"\nvi.mock("./editor/grid-view.js")${rest}`
    const head = `import { GridView } from "@/editor/grid/grid-view"\nvi.mock("./editor/grid/grid-view.js")${rest}`
    expect(judge(parity, base, head)).toBeUndefined()
  })

  it("fails an import changed to a different module", () => {
    expect(
      judge(
        parity,
        `import { GridView } from "./editor/grid-view.js"${rest}`,
        `import { GridView } from "./decks/deck.js"${rest}`,
      ),
    ).toBe(fails)
  })

  it("fails an import pointed at the moved file that used to reach another module", () => {
    expect(
      judge(
        parity,
        `import { GridView } from "./decks/deck.js"${rest}`,
        `import { GridView } from "./editor/grid/grid-view.js"${rest}`,
      ),
    ).toBe(fails)
  })

  it("fails an import added beside the rewrite", () => {
    const base = `import { GridView } from "./editor/grid-view.js"${rest}`
    const head = `import { GridView } from "./editor/grid/grid-view.js"\nimport { Deck } from "./decks/deck.js"${rest}`
    expect(judge(parity, base, head)).toBe(fails)
  })

  it("fails a side-effect import added beside the rewrite", () => {
    const base = `import { GridView } from "./editor/grid-view.js"${rest}`
    const head = `import "./decks/deck.js"\nimport { GridView } from "./editor/grid/grid-view.js"${rest}`
    expect(judge(parity, base, head)).toBe(fails)
  })

  it("fails a renamed import binding beside the rewrite", () => {
    const base = `import { GridView } from "./editor/grid-view.js"${rest}`
    const head = `import { GridView as View } from "./editor/grid/grid-view.js"${rest}`
    expect(judge(parity, base, head)).toBe(fails)
  })

  it("fails any other edit beside the rewrite", () => {
    const base = `import { GridView } from "./editor/grid-view.js"${rest}`
    const head = `import { GridView } from "./editor/grid/grid-view.js"${rest.replace("grid", "list")}`
    expect(judge(parity, base, head)).toBe(fails)
  })

  it("fails a specifier that reaches the moved file only under another tsconfig's alias", () => {
    const local = {
      "tests/browser/tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./helpers/*"] } } }),
    }
    const base = `import { GridView } from "../../apps/web/src/editor/grid-view.js"${rest}`
    const head = `import { GridView } from "@/editor/grid/grid-view"${rest}`
    expect(judge(spec, base, head, resolver([now]))).toBeUndefined()
    expect(judge(spec, base, head, resolver([now], local))).toBe(fails)
  })

  it("fails a specifier rewritten for a file the diff did not move", () => {
    const base = `import { Deck } from "./decks/deck"${rest}`
    const head = `import { Deck } from "./decks/deck.js"${rest}`
    expect(judge(parity, base, head)).toBe(fails)
  })

  it("fails a specifier that reaches no file after the move", () => {
    const base = `import { GridView } from "./editor/grid-view.js"${rest}`
    const head = `import { GridView } from "./editor/grids/grid-view.js"${rest}`
    expect(judge(parity, base, head)).toBe(fails)
  })

  it("passes a moved file whose import walks to the same file from its new folder, and fails one that reaches another", () => {
    const was = parity
    const file = "apps/web/src/parity/agent-parity.test.ts"
    const base = `import { Deck } from "./decks/deck"${rest}`
    const moved = (head) => followsMoves({ file, was, base, head, moves, resolveBase, resolveHead })
    expect(moved(`import { Deck } from "../decks/deck"${rest}`)).toBeUndefined()
    expect(moved(`import { Deck } from "../editor/editor"${rest}`)).toBe(fails)
  })

  it("fails a file the diff added or removed", () => {
    expect(judge(parity, undefined, rest)).toBe("was added")
    expect(judge(parity, rest, undefined)).toBe("was removed")
  })
})

describe("the relative paths a moved file names", () => {
  const from = (text) =>
    resolvedRelatives(text, "scripts", [["scripts/land-fixtures/a.log", "tooling/land/land-fixtures/a.log"]])
  const to = (text) => resolvedRelatives(text, "tooling/land")

  it("reads a root one folder up and a root two folders up as the same place", () => {
    expect(from('resolve(here, "..")')).toBe(to('resolve(here, "..", "..")'))
    expect(from('resolve(here, "..")')).not.toBe(to('resolve(here, "..")'))
  })

  it("leaves a lone dot alone, since a split or a join names no path", () => {
    expect(from('name.split(".")')).toBe(to('name.split(".")'))
    expect(from('name.split(".")')).toBe('name.split(".")')
  })

  it("leaves a relative string a comparison tests alone, since a prefix check names no path", () => {
    const check =
      'spec === ".." || spec !== "./" || spec.startsWith("./") || spec.endsWith("../") || list.includes("../")'
    expect(from(check)).toBe(check)
    expect(to(check)).toBe(check)
    expect(from('path.resolve(here, ".."); spec === ".."')).not.toBe(to('path.resolve(here, ".."); spec === ".."'))
  })

  it("still judges a run of paths that starts behind a comparison", () => {
    expect(from('[spec === "..", "../land.mjs"]')).not.toBe(to('[spec === "..", "../land.mjs"]'))
  })

  it("follows a folder whose files all moved together", () => {
    expect(from('join(here, "./land-fixtures")')).toBe(to('join(here, "./land-fixtures")'))
    expect(from('join(here, "./other-fixtures")')).not.toBe(to('join(here, "./other-fixtures")'))
  })
})
