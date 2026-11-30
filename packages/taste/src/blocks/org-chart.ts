import type { Theme, TreeNode, Variables } from "@airdesign/doom"

import { BlockPropertyError, type Post, blockRules, filled, posts } from "../block-props.js"
import type { Child } from "../block-tree.js"
import type { Kit } from "../parts/definition.js"
import { defineBlock } from "./definition.js"
import { laidOut } from "./laid-out.js"

const rules = blockRules({ posts: 30, ranks: 5 })

type Placed = { readonly post: Post; readonly rank: number; readonly manager: Post | undefined }

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

const refuse = (note: string): never => {
  throw new BlockPropertyError("posts", `org-chart: ${note}`)
}

const roleOf = (post: Post) => post.role.trim()
const reportsOf = (post: Post) => post.reports ?? []
const staffOf = (post: Post) => reportsOf(post).find((each) => each.staff === true)
const shownPerson = (post: Post) => (post.vacant === true ? "Vacant" : (post.person ?? "").trim())

function placed(head: Post): readonly Placed[] {
  if (head.staff === true) refuse(`${roleOf(head)} heads the chart, so it is not a staff post: remove staff`)
  const all: Placed[] = []
  const walk = (post: Post, rank: number, manager: Post | undefined) => {
    if (post.vacant === true && (post.person ?? "").trim() !== "")
      refuse(`${roleOf(post)} is vacant, so it names no person: remove the person or vacant`)
    const staff = reportsOf(post).filter((each) => each.staff === true)
    if (staff.length > 1)
      refuse(
        `${roleOf(post)} has ${String(staff.length)} staff posts: draw one office that names them, such as "${roleOf(post)} office"`,
      )
    all.push({ post, rank, manager })
    for (const report of reportsOf(post)) {
      if (report.staff === true && reportsOf(report).length > 0)
        refuse(`${roleOf(report)} is a staff post, so it manages no one: move its reports, or remove staff`)
      walk(report, report.staff === true ? rank : rank + 1, post)
    }
  }
  walk(head, 0, undefined)
  const roles = all.map(({ post }) => roleOf(post))
  const twice = roles.find((each, at) => roles.indexOf(each) !== at)
  if (twice !== undefined) {
    const managers = [
      ...new Set(
        all.flatMap(({ post, manager }) => (roleOf(post) === twice && manager !== undefined ? [roleOf(manager)] : [])),
      ),
    ]
    refuse(
      managers.length > 1
        ? `${twice} reports to ${managers.join(" and ")}: draw it under the manager who runs it. If most posts have two managers, use the architecture block`
        : `two posts are named ${twice}: give each its own name, such as "${twice} (North)"`,
    )
  }
  if (all.length > rules.posts)
    refuse(
      `the chart has ${String(all.length)} posts; draw up to ${String(rules.posts)}: collapse repeated peers into one post that states the count, such as "+4 regional managers", and expand a branch on its own slide`,
    )
  const ranks = Math.max(...all.map(({ rank }) => rank)) + 1
  if (ranks > rules.ranks)
    refuse(
      `the chart is ${String(ranks)} ranks deep; draw up to ${String(rules.ranks)}: show the top ranks here and expand a branch on its own slide`,
    )
  for (let rank = 0; rank < ranks; rank += 1) {
    const level = all.filter((each) => each.rank === rank && each.post.vacant !== true)
    const named = level.filter(({ post }) => shownPerson(post) !== "")
    if (named.length > 0 && named.length < level.length)
      refuse(
        `${roleOf(level.find(({ post }) => shownPerson(post) === "")!.post)} shows no person while ${roleOf(named[0]!.post)} on its rank does: name a person in every post of a rank, or in none`,
      )
  }
  return all
}

const postWidth = { minW: "{sizing.post}", maxW: "{sizing.post}" } as const

function box(kit: Kit, post: Post, place: { readonly rank?: number; readonly h: "fill" | "hug" }): Child {
  return kit.part(
    "node",
    {
      name: roleOf(post),
      text: roleOf(post),
      does: shownPerson(post),
      size: "detail",
      align: "center",
      outline: post.vacant === true ? "dashed" : "solid",
    },
    {
      sizing: { w: "fill", h: place.h, ...postWidth },
      ...(place.rank === undefined ? {} : { graph: { rank: place.rank } }),
    },
  )
}

function slot(kit: Kit, { post, rank }: Placed): Child {
  const staff = staffOf(post)
  if (staff === undefined) return box(kit, post, { rank, h: "fill" })
  return {
    type: "frame",
    name: `${roleOf(post)} and staff`,
    props: {
      sizing: { w: "hug", h: "fill" },
      graph: { rank },
      layout: { mode: "row", gap: "{space.600}", padding: flat, align: "center-left" },
    },
    children: [box(kit, post, { h: "fill" }), box(kit, staff, { h: "hug" })],
  }
}

function fitChart(tree: TreeNode, theme: Theme, variables: Variables): void {
  const room = Number(variables["layout.region.body.h"])
  const drawn = laidOut(tree, theme, room)
  const chart = drawn?.children[1]
  if (drawn === undefined || chart === undefined) return
  if (chart.box.w > drawn.box.w)
    refuse(
      `the chart needs ${String(Math.ceil(chart.box.w))} px across and the body holds ${String(Math.floor(drawn.box.w))} px: collapse repeated peers into one post that states the count, such as "+4 regional managers", and expand a branch on its own slide`,
    )
  if (drawn.box.h > room)
    refuse(
      `the chart needs ${String(Math.ceil(drawn.box.h))} px and a slide's body holds ${String(Math.floor(room))} px: shorten the role names, or show the top ranks here and expand a branch on its own slide`,
    )
}

export const orgChart = defineBlock({
  name: "org-chart",
  need: "explain",
  purpose: "Show who reports to whom in a reporting tree.",
  guidance:
    "Give one head post and nest each post's reports under it, up to five ranks and thirty posts. Name a person in every post of a rank or in none. Mark an empty post vacant, and an adviser who manages no one staff to draw it beside its manager.",
  layout: "graph",
  minimum: blockRules({ w: 1232 }),
  props: {
    organisation: filled("Halden Foods finance function", "the organisation the chart shows, on one line"),
    date: filled("from 1 January 2027", "when the structure applies, on one line, such as from 1 January 2027"),
    source: filled(
      "Finance structure approved by the Halden Foods board, 12 November 2026",
      "where the structure comes from, on one line",
    ),
    posts: posts([
      {
        role: "Finance",
        person: "Elena Marsh",
        reports: [
          { role: "Finance office", person: "Daniel Osei", staff: true },
          {
            role: "Treasury",
            person: "Priya Raman",
            reports: [
              { role: "Cash", person: "Tom Becker" },
              { role: "Risk", person: "Ana Lopes" },
            ],
          },
          { role: "Tax", person: "Marcus Webb" },
          {
            role: "Planning",
            person: "James Liu",
            reports: [
              { role: "Budget", person: "Hannah Price" },
              { role: "Forecast", vacant: true },
            ],
          },
        ],
      },
    ]),
  },
  variants: [],
  fit: fitChart,
  build: ({ organisation, date, source, posts: heads }, kit) => {
    if (heads.length > 1)
      refuse(
        `${heads.map(roleOf).join(" and ")} both head the chart: add the post they report to, or draw one chart for each`,
      )
    const all = placed(heads[0]!)
    const slots = all.filter(({ post }) => post.staff !== true).map((each) => slot(kit, each))
    const lines = all.flatMap(({ post, manager }) =>
      manager === undefined
        ? []
        : [
            kit.part("branch", {
              name: `${roleOf(manager)} to ${roleOf(post)}`,
              from: roleOf(manager),
              to: roleOf(post),
              direction: post.staff === true ? "right" : "down",
            }),
          ],
    )
    return {
      type: "frame",
      name: "Org chart",
      props: {
        box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{space.500}", padding: flat, align: "top-center" },
      },
      children: [
        kit.part(
          "header",
          { name: "Organisation", text: `${organisation.trim()}, ${date.trim()}`, size: "small" },
          { sizing: { w: "fill", h: "hug" } },
        ),
        {
          type: "frame",
          name: "Reporting lines",
          props: {
            sizing: { w: "hug", h: "hug" },
            layout: {
              mode: "graph",
              direction: "down",
              arrange: "tree",
              rankGap: "{space.600}",
              gap: "{gap.group}",
              padding: flat,
            },
          },
          children: [...slots, ...lines],
        },
        kit.part(
          "label",
          {
            name: "Source",
            text: `Source: ${source.trim().replace(/^source:\s*/i, "")}`,
            size: "caption",
            emphasis: "muted",
          },
          { sizing: { w: "fill", h: "hug" } },
        ),
      ],
    }
  },
})
