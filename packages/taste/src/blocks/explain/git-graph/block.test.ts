import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, lineProblems, problemRules, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const small = {
  heading: "The checkout fix is merged into main",
  branches: [{ name: "main", tip: "4b1e9d0" }, { name: "fix/checkout" }],
  commits: [
    { id: "a8c1b26", branch: "main" },
    { id: "d93f0e1", branch: "fix/checkout", parents: "a8c1b26" },
    { id: "77c2a05", branch: "main", parents: "a8c1b26" },
    { id: "4b1e9d0", branch: "main", parents: "77c2a05 d93f0e1" },
  ],
  tags: [],
}

function draw(props: object, format = formats[0]!, theme = styles[0]!.theme) {
  const { size } = format
  const {
    doom: deck,
    slides: [slide],
  } = doom.doomFromTree({ size, theme, slides: [{ children: [block("git-graph", props, { size, theme })] }] })
  const nodes = [...deck.nodes.values()]
  const named = (name: string) => nodes.find((node) => doom.propOf(node, "name") === name)
  return { deck, slide: slide!, named }
}

it("draws commits as monospace IDs on branch tracks with ordered merge parents, tips and tags", () => {
  const { named } = draw({})
  const merge = named("Commit: 9b3d6f2")
  expect(doom.propOf(named("Commit ID: 9b3d6f2"), "text")?.spans[0]?.font).toBe("Source Code Pro")
  expect(doom.propOf(named("Parent: 9b3d6f2 → 8d2e5a7"), "geometry")).toMatchObject({
    kind: "line",
    route: "straight",
    end: { node: merge?.id, site: "l" },
    arrows: ["none", "none"],
  })
  expect(doom.propOf(named("Parent ^2: 9b3d6f2 → e2b7a19"), "geometry")).toMatchObject({
    route: "elbow",
    start: { site: "r" },
    end: { node: merge?.id, site: "b" },
  })
  expect(doom.propOf(named("Parent order ^1: 9b3d6f2"), "text")?.chars).toBe("^1")
  expect(doom.propOf(named("Parent order ^2: 9b3d6f2"), "text")?.chars).toBe("^2")
  expect(doom.propOf(named("Parent order ^1: 8d2e5a7"), "text")).toBeUndefined()
  expect(doom.propOf(named("Branch tip: main"), "geometry")).toMatchObject({ kind: "path" })
  expect(doom.propOf(merge, "geometry")).toEqual({ kind: "ellipse" })
  expect(doom.propOf(named("Release tag: v26.12.1"), "geometry")).toMatchObject({ kind: "preset", name: "homePlate" })
  expect(doom.propOf(named("Branch: hotfix/refunds"), "text")?.chars).toBe("hotfix/refunds")
  expect(named("Notation key")).toBeUndefined()
})

it("notes a history without a fork and a merge and names timeline", () => {
  const [root, fix, next] = small.commits
  const unmerged = { ...small, branches: [{ name: "main", tip: "77c2a05" }, small.branches[1]] }
  for (const props of [
    { ...unmerged, commits: [root, fix, next] },
    { ...small, commits: [root, { ...fix, parents: "" }, { ...small.commits[3], parents: "a8c1b26 d93f0e1" }] },
  ]) {
    const drawn = notedDraw("git-graph", props)
    expect(drawn).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toEqual([
      { field: "commits", code: "block-form", note: expect.stringMatching(/fork.*merge commit.*timeline/u) },
    ])
  }
})

it("refuses an ambiguous history", () => {
  const [root, fix, next, merge] = small.commits
  expect(() => draw({ ...small, commits: [root, fix, next, { ...merge, parents: "77c2a05 0000000" }] })).toThrow(
    /list parent "0000000" before "4b1e9d0"/u,
  )
  expect(() => draw({ ...small, commits: [root, fix, next, { ...merge, parents: "d93f0e1 77c2a05" }] })).toThrow(
    /"77c2a05" as the first parent of "4b1e9d0"/u,
  )
  expect(() => draw({ ...small, commits: [root, fix, { ...next, id: "d93f0e1aa" }, merge] })).toThrow(/first seven/u)
  expect(() => draw({ ...small, commits: [root, { ...fix, id: "xyz" }, next, merge] })).toThrow(/hex/u)
  expect(() => draw({ ...small, branches: [{ name: "main", tip: "fffffff" }, small.branches[1]] })).toThrow(
    /point main at a listed commit/u,
  )
})

it("stacks two branch tips on one commit, each centred on it", () => {
  const { deck, slide, named } = draw({
    ...small,
    branches: [...small.branches, { name: "release/27.1", tip: "4b1e9d0" }],
  })
  const layers = doom.resolveSlide(deck, slide, estimate)
  expect(doom.slideLayoutProblems(deck, slide, layers, estimate, problemRules)).toEqual([])
  expect(named("Branch tip: release/27.1")).toBeDefined()
  expect(named("Branch: release/27.1")).toBeUndefined()
})

it("centres every tip and tag on the commit it points at, stacked with no overlap", () => {
  const pointsAt = {
    "Branch tip: feature/carts": "7c18e05",
    "Branch tip: main": "9b3d6f2",
    "Branch tip: release/26.12": "e2b7a19",
    "Branch tip: hotfix/refunds": "c41e9b0",
    "Release tag: v26.12.0": "5d07e44",
    "Release tag: v26.12.1": "e2b7a19",
  }
  for (const format of formats) {
    const { deck, slide, named } = draw({}, format)
    type Drawn = { readonly id: string; readonly box: doom.Box; readonly children?: readonly Drawn[] }
    const flat = (layers: readonly Drawn[]): Drawn[] =>
      layers.flatMap((layer) => [layer, ...flat(layer.children ?? [])])
    const layers = flat(doom.resolveSlide(deck, slide, estimate) as readonly Drawn[])
    const boxOf = (name: string) => layers.find(({ id }) => id === named(name)?.id)!.box
    const pointers = Object.entries(pointsAt).map(([name, commit]) => ({
      box: boxOf(name),
      commit: boxOf(`Commit: ${commit}`),
    }))
    for (const { box, commit } of pointers) {
      expect(box.x + box.w / 2).toBeCloseTo(commit.x + commit.w / 2, 0)
      expect(box.y + box.h <= commit.y || box.y >= commit.y + commit.h).toBe(true)
    }
    for (const [at, { box }] of pointers.entries())
      for (const { box: other } of pointers.slice(at + 1))
        expect(
          box.y + box.h <= other.y ||
            other.y + other.h <= box.y ||
            box.x + box.w <= other.x ||
            other.x + other.w <= box.x,
        ).toBe(true)
  }
})

it("holds seven ancestry columns on a wide slide and notes an eighth", () => {
  const ids = ["1a00001", "1a00002", "1a00003", "1a00004", "1a00005", "1a00006", "1a00007", "1a00008"]
  const history = (count: number) => ({
    heading: "The fix joined main after five more main commits",
    tags: [],
    branches: [{ name: "main", tip: ids[count - 1]! }, { name: "fix/a" }],
    commits: [
      { id: ids[0]!, branch: "main" },
      { id: "2b00001", branch: "fix/a", parents: ids[0]! },
      ...ids.slice(1, count - 1).map((id, at) => ({ id, branch: "main", parents: ids[at]! })),
      { id: ids[count - 1]!, branch: "main", parents: `${ids[count - 2]!} 2b00001` },
    ],
  })
  const { deck, slide } = draw(history(7))
  const layers = doom.resolveSlide(deck, slide, estimate)
  expect(doom.slideLayoutProblems(deck, slide, layers, estimate, problemRules)).toEqual([])
  expect(lineProblems(deck, layers)).toEqual([])
  const eight = notedDraw("git-graph", history(8))
  expect(eight).toMatchObject({ refused: undefined, problems: [] })
  expect(eight.notes).toEqual([
    { field: "commits", code: "block-count", note: expect.stringContaining("8 ancestry columns") },
  ])
})

it("starts the root at its declared minimum height", () => {
  const definition = blocks().find(({ name }) => name === "git-graph")!
  for (const { theme } of styles.slice(0, 1))
    for (const { size } of formats) {
      const tree = block("git-graph", {}, { size, theme })
      const props = tree.props as { readonly box: { readonly h: number }; readonly sizing: { readonly minH: number } }
      expect(props.box.h).toBe(props.sizing.minH)
      expect(definition).toBeDefined()
    }
})

describe.each(styles.map(({ id, theme }) => ({ id, theme })))("in $id", ({ theme }) => {
  it.each(formats.map((format) => ({ format, name: `${String(format.size.w)}x${String(format.size.h)}` })))(
    "draws the sample and the smallest history without layout or line problems at $name",
    ({ format }) => {
      for (const props of [{}, small]) {
        const { deck, slide } = draw(props, format, theme)
        const layers = doom.resolveSlide(deck, slide, estimate)
        expect(doom.slideLayoutProblems(deck, slide, layers, estimate, problemRules)).toEqual([])
        expect(lineProblems(deck, layers)).toEqual([])
      }
    },
  )
})

const straight = (count: number) => {
  const id = (at: number) => `1a00${at.toString(16).padStart(3, "0")}`
  return {
    heading: "Main moves on",
    tags: [],
    branches: [{ name: "main", tip: id(count) }],
    commits: Array.from({ length: count }, (_, at) => ({
      id: id(at + 1),
      branch: "main",
      ...(at === 0 ? {} : { parents: id(at) }),
    })),
  }
}

it("notes a history with no tip and refuses one whose IDs run together", () => {
  expect(notedDraw("git-graph", {}).notes).toEqual([])
  const loose = notedDraw("git-graph", { ...straight(4), branches: [{ name: "main" }] })
  expect(loose).toMatchObject({ refused: undefined, problems: [] })
  expect(loose.notes).toContainEqual({
    field: "branches",
    code: "block-form",
    note: expect.stringContaining("no branch points at a commit"),
  })
  const crowded = notedDraw("git-graph", straight(20))
  expect(crowded.notes).toContainEqual(expect.objectContaining({ note: expect.stringContaining("20 commits") }))
  expect(crowded.refused).toMatch(/^commits: .*overlaps/)
})
