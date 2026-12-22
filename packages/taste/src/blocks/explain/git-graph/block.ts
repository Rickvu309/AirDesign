import { pastMost, counts, filled, items, names as nameList, type Item, quote, advise } from "../../../tree/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { type Box, type Commit, type Placed, type Pointer, placeGraph } from "./git-graph-layout.js"
import { flat, graphFills, networkRules, routeOf, typeStep } from "../../../families/graphs/index.js"

const growth = { level: "{sizing.graphs.fill.level}", step: "{sizing.graphs.typeStep}" } as const

const slide = counts({ branches: 6, tracks: 4, commits: 12, parents: 3, tags: 3, shortId: 7 })
const alternative = "Use timeline for dated events on one axis."
const split = "Split a longer history into excerpts that share a named commit"
const { refuse, named } = networkRules("git-graph", `${alternative} ${split}`)
const told = { reads: "one history", fix: `${split}.` }
const wish = (field: string, note: string) => advise(field, "block-form", note)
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
    pastMost("commits", parents.length, slide.parents, {
      things: `parents of ${quote(label(id))}`,
      reads: "one merge",
      fix: "Merge the branches one after another.",
    })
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
  pastMost("branches", branches.length, slide.branches, { things: "branches", ...told })
  pastMost("branches", tracks.size, slide.tracks, { things: "branch tracks", ...told })
  pastMost("commits", commits.length, slide.commits, { things: "commits", ...told })
  pastMost("tags", tags.length, slide.tags, { things: "tags", ...told })
  const forks = commits.some(
    ({ track, parents }) => parents[0] !== undefined && byLabel(commits, parents[0]).track !== track,
  )
  if (!forks || !commits.some(({ parents }) => parents.length > 1))
    wish("commits", `the history shows no fork, or no merge commit with two or more parents. Add both. ${alternative}`)
  const commitOf = (field: string, ref: string, what: string) => {
    const found = ids.get(ref.trim().toLowerCase())
    return found === undefined ? refuse(field, `point ${what} at a listed commit, not ${quote(ref)}`) : label(found)
  }
  const tips = [...names.values()].flatMap(({ name, tip = "" }) => {
    if (tip.trim() === "") {
      if (!tracks.has(name)) refuse("branches", `give ${name} commits or a tip`)
      return []
    }
    return [{ name, commit: commitOf("branches", tip, name) }]
  })
  const own = (name: string, commit: string) =>
    byLabel(commits, commit).track === [...names.keys()].indexOf(name) &&
    tips.filter((other) => other.commit === commit).length === 1 &&
    commits.findLast((other) => other.track === byLabel(commits, commit).track)?.id === commit
  const pointers: Pointer[] = [
    ...tags.map(({ name, commit }): Pointer => {
      if (!refName.test(name.trim())) refuse("tags", `write tag ${quote(name)} as a Git ref name without spaces`)
      return { name: name.trim(), commit: commitOf("tags", commit, name.trim()), kind: "tag" }
    }),
    ...tips.map(({ name, commit }): Pointer => ({ name, commit, kind: own(name, commit) ? "flag" : "tip" })),
  ]
  if (tips.length === 0)
    wish(
      "branches",
      "no branch points at a commit. Set the tip of at least one branch so the reader sees where it stands.",
    )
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
    if (kind === "flag") return { w: kit.number("{sizing.gitGraph.flag.w}"), h: kit.number("{sizing.gitGraph.flag.h}") }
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
  const size = (words: string, style: "body" | "body2" | "caption") => {
    const { w, h } = kit.labelSize(words, style)
    return { w: Math.ceil(w), h: Math.ceil(h) }
  }
  const place = (gap: number) =>
    placeGraph(
      history.commits,
      history.pointers,
      {
        name: (track) => {
          const { w, h } = size(
            `**${history.names[track]!}**`,
            typeStep(kit, growth.step, "subheading") === "subheading" ? "body2" : "body",
          )
          return { w: w + kit.number("{sizing.gitGraph.nameSlack}"), h }
        },
        pointer: pointerSize,
        mark: (order) => {
          const { w, h } = size(`^${String(order)}`, "caption")
          return { w: w + kit.number("{sizing.gitGraph.markSlack}"), h }
        },
        id: (id) => ({
          w: Math.ceil(id.length * kit.number("{sizing.gitGraph.idAdvance}")),
          h: size(id, "body2").h,
        }),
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
        markBack: kit.number("{sizing.gitGraph.markBack}"),
        markLift: kit.number("{sizing.gitGraph.markLift}"),
        idGap: kit.number("{sizing.gitGraph.idGap}"),
        legGap: kit.number("{sizing.gitGraph.legGap}"),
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
  pastMost("commits", placed.columns, kit.number("{sizing.gitGraph.columns}"), { things: "ancestry columns", ...told })
  return { ...placed, branchNames: history.names }
}

export const gitGraph = defineBlock({
  name: "git-graph",
  evidence: ["Git branches, merges and release tags"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show how Git branches fork and merge, with commit IDs, ordered parents, tips and release tags.",
  guidance: `List branches top to bottom, each with an optional tip commit. List commits oldest first, each with a short hex ID, its branch, and its parents in order, first parent first, separated by spaces. A branch's first commit forks from a commit on another branch, and each later commit's first parent is the commit before it on the same branch. A merge commit lists the merged branch's commit as its second parent. Tags mark release commits. Put linked branches next to each other. Path names the commit IDs of the route to light, in order; it defaults to the last merge, and an empty path lights nothing. ${split}.`,
  advice: split,
  layout: "graph",
  minimum: { w: "{sizing.gitGraph.room}", h: "{sizing.gitGraph.minimum.h}" },
  props: {
    heading: filled("hotfix/refunds reached main via v26.12.1; feature/carts has not merged"),
    branches: items(
      ["name"],
      sample.branches,
      { min: 2, max: slide.branches, deferMax: true, least: 1 },
      ["tip"],
      split,
    ),
    commits: items(
      ["id", "branch"],
      sample.commits,
      { min: 3, max: slide.commits, deferMax: true, least: 2 },
      ["parents"],
      alternative,
    ),
    tags: items(["name", "commit"], sample.tags, { min: 0, max: slide.tags, deferMax: true }),
    path: nameList(
      ["c41e9b0", "e2b7a19", "9b3d6f2"],
      { min: 0, max: slide.commits, deferMax: true },
      "commit IDs along the parent route to light, or none",
    ),
  },
  savedDefaults: { path: [] },
  fill: (_, kit) => graphFills(kit, ["{sizing.gitGraph.pitch}", "{sizing.gitGraph.rowGap}"], growth),
  variants: [],
  build: (props, kit) => {
    const placed = layoutOf(props, kit)
    const { heading, path } = props
    const short = (id: string) => id.toLowerCase().slice(0, slide.shortId)
    const route = routeOf(
      path,
      (id) => placed.commits.has(short(id)),
      refuse,
      "commit",
      () => {
        const merge = placed.links.findLast(({ kind }) => kind === "merge")
        return merge === undefined ? [] : [merge.from, merge.to]
      },
    ).map(short)
    const litPairs = new Set(route.slice(1).map((id, at) => [route[at]!, id].sort().join(" ")))
    const commitName = (id: string) => `Commit: ${id}`
    const grow = (kit.number("{sizing.gitGraph.litCommit}") - kit.number("{sizing.gitGraph.commit.h}")) / 2
    const commits = [...placed.commits].flatMap(([id, slot]) => {
      const lit = route.includes(id)
      const spot = placed.ids.get(id)!
      return [
        kit.part(
          "git-commit",
          { name: commitName(id), emphasis: lit ? "emphasised" : "default" },
          {
            box: lit
              ? box(slot.x - grow, slot.y - grow, slot.w + 2 * grow, slot.h + 2 * grow)
              : box(slot.x, slot.y, slot.w, slot.h),
            sizing: fixed,
          },
        ),
        {
          type: "frame",
          name: `Commit ID place: ${id}`,
          props: {
            ...at(spot),
            layout: {
              mode: "row",
              gap: 0,
              padding: flat,
              align: spot.side === "beside" ? "center-right" : "center-center",
            },
          },
          children: [kit.part("code-mark", { name: `Commit ID: ${id}`, code: id })],
        } satisfies LayoutFrame,
      ]
    })
    const links = placed.links.map(({ from, to, order, kind, side }) =>
      kit.part("branch", {
        emphasis: litPairs.has([from, to].sort().join(" ")) ? "emphasised" : "default",
        weight: litPairs.has([from, to].sort().join(" ")) ? "default" : "cardinality",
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
          size: typeStep(kit, growth.step, "subheading"),
          align: "right",
          alignV: "center",
        },
        at(name),
      ),
    )
    const pointers = placed.pointers.map(({ pointer, ...where }) =>
      pointer.kind === "flag"
        ? kit.part(
            "git-commit",
            {
              name: `Branch tip: ${pointer.name}`,
              mark: where.y < placed.commits.get(pointer.commit)!.y ? "flag up" : "flag down",
              emphasis: route.includes(pointer.commit) ? "emphasised" : "default",
            },
            at(where),
          )
        : pointer.kind === "tip"
          ? kit.part("tag", { name: `Branch tip: ${pointer.name}`, text: pointer.name }, at(where))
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
        {
          type: "frame",
          name: "Heading row",
          props: {
            box: box(0, 0, width, 0),
            sizing: { w: "fixed", h: "hug" },
            layout: { mode: "row", gap: kit.number("{space.300}"), padding: flat, align: "bottom-left" },
          },
          children: [
            kit.part(
              "header",
              { name: "Heading", text: heading.trim(), size: "small" },
              { sizing: { w: "fill", h: "hug" } },
            ),
            ...(placed.pointers.some(({ pointer }) => pointer.kind === "flag")
              ? [
                  {
                    type: "frame",
                    name: "Key: branch tip",
                    props: {
                      sizing: { w: "hug", h: "hug" },
                      layout: { mode: "row", gap: kit.number("{space.150}"), padding: flat, align: "center-right" },
                    },
                    children: [
                      kit.part(
                        "git-commit",
                        { name: "Key: branch tip flag", mark: "flag up" },
                        {
                          box: box(
                            0,
                            0,
                            kit.number("{sizing.gitGraph.flag.w}"),
                            kit.number("{sizing.gitGraph.flag.h}"),
                          ),
                          sizing: fixed,
                        },
                      ),
                      kit.part(
                        "label",
                        {
                          name: "Key: branch tip words",
                          text: "Branch tip",
                          size: "caption",
                          emphasis: "muted",
                          fit: "hug",
                        },
                        { sizing: { w: "hug", h: "hug" } },
                      ),
                    ],
                  } satisfies LayoutFrame,
                ]
              : []),
          ],
        } satisfies LayoutFrame,
        graph,
      ],
    }
  },
})
