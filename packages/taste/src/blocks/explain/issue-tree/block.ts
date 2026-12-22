import { pastMost, advise, BlockPropertyError, type Finding, keysOf, text, counts, quote } from "../../../tree/index.js"
import { type Branch, branches } from "../../../tree-props.js"
import { type Child, noPadding, originBox, rowFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

type Placed = { readonly branch: Branch; readonly depth: number; readonly parent: string | undefined }

const rules = counts({ split: 4, levels: 3, leaves: 12, fullSizeLeaves: 8, fullSizeChars: 80, deepest: 6 })

const statusWords: Readonly<Record<Finding, string>> = { proven: "Proven", disproven: "Disproven", open: "Open" }
const tones = { proven: "emphasised", disproven: "muted", open: "default" } as const

const refuse = (note: string): never => {
  throw new BlockPropertyError("branches", `issue-tree: ${note}`)
}

function placed(question: string, tree: readonly Branch[]): readonly Placed[] {
  const all: Placed[] = []
  const walk = (branch: Branch, depth: number, parent: string | undefined) => {
    const kids = branch.children ?? []
    if (kids.length === 1)
      advise(
        "branches",
        "block-form",
        `${quote(branch.text)} has one branch, which only restates it. Split it into 2 to ${String(rules.split)} that together cover it, or merge the two.`,
      )
    pastMost("branches", kids.length, rules.split, {
      things: `branches under ${quote(branch.text)}`,
      reads: "a split",
      fix: "Group the ones that belong together under one branch.",
    })
    if (kids.length > 0 && branch.status !== undefined)
      refuse(`${quote(branch.text)} has children, so they carry its status; remove its status`)
    if (kids.length === 0 && branch.status === undefined)
      refuse(`${quote(branch.text)} needs a status: proven, disproven or open`)
    all.push({ branch, depth, parent })
    for (const kid of kids) walk(kid, depth + 1, branch.text)
  }
  walk({ text: question, children: tree }, 0, undefined)
  const said = all.map(({ branch }) => branch.text)
  const twice = said.find((each, at) => said.indexOf(each) !== at)
  if (twice !== undefined) refuse(`${quote(twice)} appears twice; each node in a tree says something different`)
  return all
}

const isLeaf = ({ branch }: Placed) => (branch.children ?? []).length === 0
const lit = (branch: Branch): boolean =>
  (branch.children ?? []).length === 0 ? branch.status === "proven" : (branch.children ?? []).some(lit)

function leafRow(
  kit: Kit,
  { branch, depth }: Placed,
  key: string,
  levels: number,
  small: boolean,
  compact: boolean,
): Child {
  const status = branch.status ?? "open"
  return rowFrame(
    `${key} row`,
    {
      sizing: { w: "fill", h: "hug" },
      graph: { rank: depth, span: levels - depth + 1 },
      gap: "{gap.related}",
      padding: { t: "{space.050}", r: 0, b: "{space.050}", l: "{gap.related}" },
      align: "center-left",
    },
    [
      status === "proven"
        ? kit.part("highlight", { name: key, text: branch.text, look: "finding", size: small ? "small" : "regular" })
        : kit.part("note", {
            name: key,
            text: branch.text,
            emphasis: tones[status],
            size: small ? "small" : "regular",
          }),
      kit.part(
        "label",
        { name: `${key} status`, text: statusWords[status], size: "small", emphasis: tones[status] },
        {
          sizing: { w: "hug", h: "hug", minW: compact ? "{sizing.issueTree.status}" : "{sizing.issueTree.wideStatus}" },
        },
      ),
    ],
  )
}

export const issueTree = defineBlock({
  name: "issue-tree",
  evidence: ["Parent goals, hypotheses or connected concepts"],
  purpose: "Map hypotheses.",
  guidance:
    "Give each parent two to four branches that together cover it. Use two or three levels and up to twelve leaves.",
  layout: "graph",
  minimum: { w: "{sizing.issueTree.minimum.w}" },
  fitWidth: true,
  props: {
    question: text("Why did operating profit fall 12% in Q3?"),
    branches: {
      ...branches(
        [
          {
            text: "Revenue fell",
            children: [
              { text: "Prices fell: list prices and discounts held", status: "disproven" },
              {
                text: "Volume fell",
                children: [
                  { text: "Fewer customers: active accounts down 9%", status: "proven" },
                  { text: "Each customer ordered less: basket size flat", status: "disproven" },
                ],
              },
              { text: "Mix shifted to cheaper products: premium share held", status: "disproven" },
            ],
          },
          {
            text: "Costs rose",
            children: [
              { text: "Cost of goods rose: supplier invoices due in October", status: "open" },
              { text: "Operating costs rose: flat at $41M", status: "disproven" },
            ],
          },
        ],
        rules.deepest,
      ),
      type: branches([], rules.levels).type,
    },
  },
  variants: [],
  build: ({ question, branches: tree }, kit, _form, width) => {
    if (question.trim() === "")
      throw new BlockPropertyError("question", "issue-tree: ask the question the tree answers")
    if (tree.length === 0) refuse("give the question the branches that answer it")
    const all = placed(question, tree)
    const leaves = all.filter(isLeaf)
    const levels = Math.max(...leaves.map(({ depth }) => depth))
    if (levels < 2)
      advise(
        "branches",
        "block-form",
        `the tree has one level; it reads best with 2 to ${String(rules.levels)} under the question. Give each branch its hypotheses, or list the answers.`,
      )
    const fix = "Give each branch its own slide."
    pastMost("branches", leaves.length, rules.leaves, { things: "leaves", reads: "an issue tree", fix })
    pastMost("branches", levels, rules.levels, { things: "levels", reads: "an issue tree", fix })
    const small =
      leaves.length > rules.fullSizeLeaves || leaves.some(({ branch }) => branch.text.length > rules.fullSizeChars)
    const compact =
      (width ?? kit.number("{layout.region.body.w}")) < kit.number("{layout.region.issueTree.compactBelow}")
    const keyed = keysOf(all.map(({ branch }) => branch.text))
    const keys = new Map(all.map(({ branch }, at) => [branch.text, keyed[at]!]))
    const keyOf = (said: string) => keys.get(said)!
    const nodes = all.map((each) =>
      isLeaf(each)
        ? leafRow(kit, each, keyOf(each.branch.text), levels, small, compact)
        : kit.part(
            "node",
            {
              name: keyOf(each.branch.text),
              text: each.branch.text,
              emphasis: lit(each.branch) ? "emphasised" : "default",
              size: "small",
            },
            { sizing: { w: "fill", h: "hug" }, graph: { rank: each.depth } },
          ),
    )
    const lines = all
      .filter(({ parent }) => parent !== undefined)
      .toSorted((one, two) => Number(lit(one.branch)) - Number(lit(two.branch)))
      .map((each) =>
        kit.part("branch", {
          name: `${keyOf(each.parent!)} to ${keyOf(each.branch.text)}`,
          from: keyOf(each.parent!),
          to: isLeaf(each) ? `${keyOf(each.branch.text)} row` : keyOf(each.branch.text),
          emphasis: lit(each.branch) ? "emphasised" : "default",
        }),
      )
    return {
      type: "frame",
      name: "Issue tree",
      props: {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        layout: {
          mode: "graph",
          direction: "right",
          arrange: "tree",
          ranks: [
            ...Array.from({ length: levels }, () => ({ fr: kit.number("{layout.region.issueTree.branchShare}") })),
            {
              fr: kit.number(
                compact ? "{layout.region.issueTree.leafShare}" : "{layout.region.issueTree.wideLeafShare}",
              ),
            },
          ],
          rankGap: levels === 2 ? "{space.700}" : "{space.600}",
          gap: "{space.100}",
          padding: noPadding,
        },
      },
      children: [...nodes, ...lines],
    }
  },
})
