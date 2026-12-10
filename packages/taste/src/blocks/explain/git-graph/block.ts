import { counts, filled, items, type Item, quote } from "../../../tree/index.js"
import type { Child, LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { type Box, type Commit, type Placed, type Pointer, placeGraph } from "./git-graph-layout.js"
import { flat, networkRules } from "../../../families/graphs/index.js"

const slide = counts({ branches: 6, tracks: 4, commits: 12, parents: 3, tags: 3, shortId: 7 })
const alternative = "Use timeline for dated events on one axis."
const split = "Split a longer history into excerpts that share a named commit"
const { refuse, named } = networkRules("git-graph", `${alternative} ${split}`)
const hex = /^[0-9a-f]{4,40}$/u
const refName = /^[^\s~^:?*[\\]+$/u
const fixed = { w: "fixed", h: "fixed" } as const

const sample = {
  branches: [
    { name: "feature/carts", tip: "7c18e05" },
    { name: "main", tip: "9b3d6f2" },
    { name: "release/26.12", tip: "e2b7a19" },
    { name: "hotfix/refunds", tip: "c41e9b0" },
  ],
  commits: [
    { id: "3f9a2c1", branch: "main" },
    { id: "a8c1b26", branch: "main", parents: "3f9a2c1" },
    { id: "6e4d0b9", branch: "feature/carts", parents: "3f9a2c1" },
    { id: "5d07e44", branch: "release/26.12", parents: "a8c1b26" },
    { id: "c41e9b0", branch: "hotfix/refunds", parents: "5d07e44" },
    { id: "0f2a7d3", branch: "main", parents: "a8c1b26" },
    { id: "7c18e05", branch: "feature/carts", parents: "6e4d0b9" },
    { id: "b7f3c92", branch: "release/26.12", parents: "5d07e44" },
    { id: "1c6b8f4", branch: "main", parents: "0f2a7d3" },
    { id: "e2b7a19", branch: "release/26.12", parents: "b7f3c92 c41e9b0" },
    { id: "8d2e5a7", branch: "main", parents: "1c6b8f4" },
    { id: "9b3d6f2", branch: "main", parents: "8d2e5a7 e2b7a19" },
  ],
  tags: [
    { name: "v26.12.0", commit: "5d07e44" },
    { name: "v26.12.1", commit: "e2b7a19" },
  ],
}

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const at = ({ x, y, w, h }: Box) => ({ box: box(x, y, w, h), sizing: fixed })

type Props = {
  readonly branches: readonly Item<"name", "tip">[]
  readonly commits: readonly Item<"id" | "branch", "parents">[]
  readonly tags: readonly Item<"name" | "commit">[]
}

function historyOf({ branches, commits: rawCommits, tags }: Props) {
  const names = named("branches", branches)
  if ([...names.keys()].some((name) => !refName.test(name)))
    refuse("branches", "write each branch as a Git ref name without spaces")
  const ids = new Map<string, string>()
  const label = (id: string) => id.slice(0, slide.shortId)
  const tracks = new Map<string, number>()
  const commits: Commit[] = []
  for (const { id: raw, branch: owner, parents: written = "" } of rawCommits) {
    const id = raw.trim().toLowerCase()
    if (!hex.test(id)) refuse("commits", `give ${quote(raw)} a commit ID of 4 to 40 hex characters`)
    if (ids.has(id)) refuse("commits", `list commit ${id} once`)
    if ([...ids.keys()].some((other) => label(other) === label(id)))
      refuse("commits", `give commits whose first seven characters differ, not two starting ${quote(label(id))}`)
    const branch = owner.trim()
    if (!names.has(branch)) refuse("commits", `put ${quote(label(id))} on a listed branch, not ${quote(owner)}`)
    const parents = written
      .split(/[\s,]+/u)
      .filter(Boolean)
      .map((parent) => {
        const known = ids.get(parent.toLowerCase()) ?? ids.get(label(parent.toLowerCase()))
        return known ?? refuse("commits", `list parent ${quote(parent)} before ${quote(label(id))}`)
      })
    if (new Set(parents).size !== parents.length) refuse("commits", `name each parent of ${quote(label(id))} once`)
    if (parents.length > slide.parents) refuse("commits", `give ${quote(label(id))} at most three parents`)
    if (!tracks.has(branch)) tracks.set(branch, tracks.size)
    const track = [...names.keys()].indexOf(branch)
    const previous = commits.findLast((commit) => commit.track === track)
    if (previous !== undefined && parents[0] !== previous.id)
      refuse(
        "commits",
        `give ${quote(previous.label)} as the first parent of ${quote(label(id))}, the commit before it on ${quote(branch)}`,
      )
    if (previous === undefined && parents[0] !== undefined && byLabel(commits, parents[0]).track === track)
      refuse("commits", `fork ${branch} from another branch`)
    for (const parent of parents.slice(1))
      if (byLabel(commits, parent).track === track)
        refuse("commits", `merge ${quote(label(parent))} into ${quote(label(id))} from another branch`)
    commits.push({ id: label(id), label: label(id), track, parents: parents.map(label) })
    ids.set(id, id)
    ids.set(label(id), id)
  }
  if (tracks.size > slide.tracks) refuse("branches", `draw at most ${String(slide.tracks)} branch tracks. ${split}`)
  const forks = commits.some(
    ({ track, parents }) => parents[0] !== undefined && byLabel(commits, parents[0]).track !== track,
  )
  if (!forks || !commits.some(({ parents }) => parents.length > 1))
    refuse("commits", "show ordered parents with a branch fork and a merge commit with two or more parents")
  const commitOf = (field: string, ref: string, what: string) => {
    const found = ids.get(ref.trim().toLowerCase())
    return found === undefined ? refuse(field, `point ${what} at a listed commit, not ${quote(ref)}`) : label(found)
  }
  const pointers: Pointer[] = [
    ...[...names.values()].flatMap(({ name, tip = "" }): Pointer[] => {
      if (tip.trim() === "") {
        if (!tracks.has(name)) refuse("branches", `give ${name} commits or a tip`)
        return []
      }
      return [{ name, commit: commitOf("branches", tip, name), kind: "tip" }]
    }),
    ...tags.map(({ name, commit }): Pointer => {
      if (!refName.test(name.trim())) refuse("tags", `write tag ${quote(name)} as a Git ref name without spaces`)
      return { name: name.trim(), commit: commitOf("tags", commit, name.trim()), kind: "tag" }
    }),
  ]
  if (!pointers.some(({ kind }) => kind === "tip")) refuse("branches", "point at least one branch tip at its commit")
  if (new Set(tags.map(({ name }) => name.trim())).size !== tags.length) refuse("tags", "give each tag once")
  return { names: [...names.keys()], commits, pointers }
}

function byLabel(commits: readonly Commit[], id: string): Commit {
  return commits.find((commit) => commit.id === id.slice(0, slide.shortId))!
}

function layoutOf(props: Props, kit: Kit): Placed & { readonly branchNames: readonly string[] } {
  const history = historyOf(props)
  const pointerSize = ({ name, kind }: Pointer) => {
    const { w, h } = kit.labelSize(name, "label")
    return kind === "tip"
      ? {
          w: Math.ceil(w) + 2 * kit.number("{part.tag.inset.x}"),
          h: Math.ceil(h) + 2 * kit.number("{part.tag.inset.y}"),
        }
      : {
          w: Math.ceil(w) + kit.number("{part.git-tag.point}") + kit.number("{part.git-tag.inset.x}"),
          h: Math.ceil(h) + 2 * kit.number("{part.git-tag.inset.y}"),
        }
  }
  const size = (words: string, style: "label" | "caption") => {
    const { w, h } = kit.labelSize(words, style)
    return { w: Math.ceil(w), h: Math.ceil(h) }
  }
  const place = (gap: number) =>
    placeGraph(
      history.commits,
      history.pointers,
      {
        name: (track) => {
          const { w, h } = size(history.names[track]!, "label")
          return { w: w + kit.number("{sizing.gitGraph.nameSlack}"), h }
        },
        pointer: pointerSize,
        mark: (order) => {
          const { w, h } = size(`^${String(order)}`, "caption")
          return { w: w + kit.number("{sizing.gitGraph.markSlack}"), h }
        },
      },
      {
        commit: { w: kit.number("{sizing.gitGraph.commit.w}"), h: kit.number("{sizing.gitGraph.commit.h}") },
        gap,
        pitch: kit.number("{sizing.gitGraph.pitch}"),
        nameGap: kit.number("{sizing.gitGraph.nameGap}"),
        pointerGap: kit.number("{sizing.gitGraph.pointerGap}"),
        pointerSpace: kit.number("{sizing.gitGraph.pointerSpace}"),
        rowGap: kit.number("{sizing.gitGraph.rowGap}"),
        markGap: kit.number("{sizing.gitGraph.markGap}"),
        clearance: kit.number("{sizing.gitGraph.clearance}"),
      },
    )
  const widest = place(kit.number("{sizing.gitGraph.gap}"))
  const room = kit.number("{sizing.gitGraph.room}")
  const placed =
    typeof widest === "string" || widest.w <= room || widest.columns < 2
      ? widest
      : place(
          Math.max(
            kit.number("{sizing.gitGraph.minimumGap}"),
            kit.number("{sizing.gitGraph.gap}") - Math.ceil((widest.w - room) / (widest.columns - 1)),
          ),
        )
  if (typeof placed === "string") return refuse("commits", placed)
  if (placed.columns > kit.number("{sizing.gitGraph.columns}"))
    refuse("commits", `use at most ${String(kit.number("{sizing.gitGraph.columns}"))} ancestry columns. ${split}`)
  return { ...placed, branchNames: history.names }
}

const keyWords = (kit: Kit) =>
  [
    `${kit.number("{part.git-commit.radius}") > 0 ? "Rounded box" : "Box"}: commit, short ID`,
    "Row: one branch, named where it starts",
    "Line: parent link, parent on the left",
    "^1, ^2: a merge's first and second parent",
  ].join("; ")

function keyOf(kit: Kit, width: number, tags: boolean): LayoutFrame {
  const entry = (name: string, sample: Child, words: string): LayoutFrame => ({
    type: "frame",
    name,
    props: {
      sizing: { w: "hug", h: "hug" },
      layout: { mode: "row", gap: kit.number("{sizing.gitGraph.keySampleGap}"), padding: flat, align: "center-left" },
    },
    children: [
      sample,
      kit.part(
        "label",
        { name: `${name} meaning`, text: words, size: "caption", fit: "hug" },
        { sizing: { w: "hug", h: "hug" } },
      ),
    ],
  })
  const tagSample = (): Child => {
    const { w, h } = kit.labelSize("tag", "label")
    return kit.part(
      "git-tag",
      { name: "Key release tag", text: "tag" },
      {
        box: box(
          0,
          0,
          Math.ceil(w) + kit.number("{part.git-tag.point}") + kit.number("{part.git-tag.inset.x}"),
          Math.ceil(h) + 2 * kit.number("{part.git-tag.inset.y}"),
        ),
        sizing: fixed,
      },
    )
  }
  return {
    type: "frame",
    name: "Notation key",
    props: {
      box: box(0, 0, width, 0),
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", gap: kit.number("{sizing.gitGraph.keyGap}"), padding: flat, align: "top-left" },
    },
    children: [
      {
        type: "frame",
        name: "Pointer key",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "row",
            gap: kit.number("{sizing.gitGraph.keyEntryGap}"),
            padding: flat,
            align: "center-left",
            wrap: true,
          },
        },
        children: [
          entry(
            "Key branch tip",
            kit.part("tag", { name: "Key branch tip sample", text: "branch", emphasis: "emphasised" }),
            "Branch tip: moves to each new commit",
          ),
          ...(tags ? [entry("Key tag", tagSample(), "Release tag: fixed on one commit")] : []),
        ],
      },
      kit.part("label", { name: "Line key", text: keyWords(kit), size: "caption", emphasis: "muted" }),
    ],
  }
}

export const gitGraph = defineBlock({
  name: "git-graph",
  evidence: ["Git branches, merges and release tags"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show how Git branches fork and merge, with commit IDs, ordered parents, tips and release tags.",
  guidance: `List branches top to bottom, each with an optional tip commit. List commits oldest first, each with a short hex ID, its branch, and its parents in order, first parent first, separated by spaces. A branch's first commit forks from a commit on another branch, and each later commit's first parent is the commit before it on the same branch. A merge commit lists the merged branch's commit as its second parent. Tags mark release commits. Put linked branches next to each other. ${split}.`,
  advice: split,
  layout: "graph",
  minimum: { w: "{sizing.gitGraph.room}", h: "{sizing.gitGraph.minimum.h}" },
  props: {
    heading: filled("hotfix/refunds reached main via v26.12.1; feature/carts has not merged"),
    branches: items(["name"], sample.branches, { min: 2, max: slide.branches }, ["tip"], split),
    commits: items(["id", "branch"], sample.commits, { min: 3, max: slide.commits }, ["parents"], alternative),
    tags: items(["name", "commit"], sample.tags, { min: 0, max: slide.tags }),
  },
  variants: [],
  build: (props, kit) => {
    const placed = layoutOf(props, kit)
    const { heading, tags } = props
    const commitName = (id: string) => `Commit: ${id}`
    const commits = [...placed.commits].map(([id, at]) =>
      kit.part(
        "git-commit",
        { name: commitName(id) },
        {
          box: box(at.x, at.y, at.w, at.h),
          sizing: fixed,
          layout: { mode: "row", gap: 0, padding: flat, align: "center-center" },
          children: [kit.part("code-mark", { name: `Commit ID: ${id}`, code: id })],
        },
      ),
    )
    const links = placed.links.map(({ from, to, order, kind, side }) =>
      kit.part("branch", {
        name: kind === "merge" ? `Parent ^${String(order)}: ${to} → ${from}` : `Parent: ${to} → ${from}`,
        from: commitName(from),
        to: commitName(to),
        direction:
          kind === "track"
            ? "right"
            : kind === "fork"
              ? side === "b"
                ? "down-right"
                : "up-right"
              : side === "b"
                ? "right-up"
                : "right-down",
        route: kind === "track" ? "straight" : "elbow",
      }),
    )
    const trackNames = placed.names.map(({ track, ...name }) =>
      kit.part(
        "label",
        {
          name: `Branch: ${placed.branchNames[track]!}`,
          text: placed.branchNames[track]!,
          size: "small",
          align: "right",
          alignV: "center",
        },
        at(name),
      ),
    )
    const pointers = placed.pointers.map(({ pointer, ...where }) =>
      pointer.kind === "tip"
        ? kit.part(
            "tag",
            { name: `Branch tip: ${pointer.name}`, text: pointer.name, emphasis: "emphasised" },
            at(where),
          )
        : kit.part("git-tag", { name: `Release tag: ${pointer.name}`, text: pointer.name }, at(where)),
    )
    const marks = placed.marks.map(({ commit, order, align, ...where }) =>
      kit.part(
        "label",
        {
          name: `Parent order ^${String(order)}: ${commit}`,
          text: `^${String(order)}`,
          size: "caption",
          emphasis: "muted",
          align,
        },
        at(where),
      ),
    )
    const width = Math.ceil(placed.w)
    const graph: LayoutFrame = {
      type: "frame",
      name: "Commit graph",
      props: { box: box(0, 0, width, Math.ceil(placed.h)), sizing: fixed, layout: { mode: "none" } },
      children: [...trackNames, ...commits, ...links, ...pointers, ...marks],
    }
    return {
      type: "frame",
      name: "Git graph",
      props: {
        box: { ...box(0, 0, 0, 0), w: "{sizing.gitGraph.room}", h: "{sizing.gitGraph.minimum.h}" },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: kit.number("{sizing.gitGraph.blockGap}"), padding: flat, align: "top-center" },
      },
      children: [
        kit.part(
          "header",
          { name: "Heading", text: heading.trim(), size: "smaller" },
          { sizing: { w: "fixed", h: "hug" }, box: box(0, 0, width, 0) },
        ),
        graph,
        keyOf(kit, width, tags.length > 0),
      ],
    }
  },
})
