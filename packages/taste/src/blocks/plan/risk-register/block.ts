import { advise, BlockPropertyError, type Emphasis, type Item, items, keysOf, counts } from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { gridOf, ruledRows, stacked, underRule } from "../../../families/tables/index.js"

type Risk = Item<"risk" | "rating" | "owner" | "response">

const riskRules = counts({ fewest: 2, most: 8 })
const ratings: Readonly<Record<string, Emphasis>> = { High: "emphasised", Medium: "default", Low: "muted" }
const levels = Object.keys(ratings)
const heads = ["Risk", "Rating", "Owner", "Response"] as const
const [riskHead, ratingHead, ownerHead, responseHead] = heads
type Head = (typeof heads)[number]
const gutter = "{space.200}"
const band = "{space.150}"
const notRated = "Not yet rated"
const bodyBox = { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false } as const

const advice = "Keep the risks that need action now and move the rest to a backup register, highest rating first."

function levelOf(risk: Risk): string {
  const said = risk.rating.trim()
  if (said === "") return ""
  const level = levels.find((each) => each.toLowerCase() === said.toLowerCase())
  if (level === undefined)
    throw new BlockPropertyError(
      "risks",
      `risk-register: rate ${JSON.stringify(risk.risk)} High, Medium or Low, or leave it empty while it is not yet rated, not ${JSON.stringify(said)}.`,
    )
  return level
}

function holder(shown: readonly Head[], head: Head, kind: "head" | "body", children: readonly Child[]): LayoutFrame {
  return columnFrame(
    head,
    {
      cell: { row: 0, col: shown.indexOf(head) },
      sizing: { w: "fill", h: "fill" },
      padding: { t: kind === "head" ? 0 : band, r: head === shown.at(-1) ? 0 : gutter, b: band, l: 0 },
      align: kind === "head" ? "bottom-left" : "top-left",
    },
    children,
  )
}

const said = (kit: Kit, words: string) =>
  words.trim() === "" ? [] : [kit.part("cell", { name: "Words", text: words.trim() })]

function registerFrame(risks: readonly (Risk & { readonly level: string })[], kit: Kit): LayoutFrame {
  const filled = (field: "owner" | "response") => risks.some((risk) => risk[field].trim() !== "")
  const shown = heads.filter(
    (head) => (head !== ownerHead || filled("owner")) && (head !== responseHead || filled("response")),
  )
  const riskShare = kit.number("{layout.region.riskRegister.riskShare}")
  const ratingShare = kit.number("{layout.region.riskRegister.ratingShare}")
  const ownerShare = kit.number("{layout.region.riskRegister.ownerShare}")
  const shares: Readonly<Record<Head, number>> = {
    [riskHead]: riskShare,
    [ratingHead]: ratingShare,
    [ownerHead]: ownerShare,
    [responseHead]: 1 - riskShare - ratingShare - ownerShare,
  }
  const grid = gridOf(
    shown.map((head) => ({ fr: shares[head] })),
    0,
    underRule,
  )
  const cell = (head: Head, children: readonly Child[]) =>
    shown.includes(head) ? [holder(shown, head, "body", children)] : []
  return {
    type: "frame",
    name: "Risks",
    props: { box: bodyBox, sizing: { w: "fixed", h: "hug" }, layout: stacked },
    children: ruledRows(kit, {
      header: shown.map((head) =>
        holder(shown, head, "head", [kit.part("cell", { name: "Name", text: head, role: "head" })]),
      ),
      body: risks.map((risk) => [
        holder(shown, riskHead, "body", [kit.part("label", { name: "Words", text: risk.risk, table: "body" })]),
        holder(shown, ratingHead, "body", [
          risk.level === ""
            ? kit.part("cell", { name: "Words", text: notRated, emphasis: "muted" })
            : kit.part("tag", {
                name: "Level",
                text: risk.level,
                emphasis: ratings[risk.level],
              }),
        ]),
        ...cell(ownerHead, said(kit, risk.owner)),
        ...cell(responseHead, said(kit, risk.response)),
      ]),
      rowNames: keysOf(risks.map(({ risk }) => risk)).map((key) => `Risk: ${key}`),
      total: false,
      grid,
    }),
  }
}

export const riskRegister = defineBlock({
  name: "risk-register",
  evidence: ["Risks, impact and mitigation owners"],
  purpose: "Show who acts on each risk and how.",
  guidance:
    'One risk per row, stated as an event with its cause and its consequence, such as "Supplier delays shelving, so two stores open late". Rate each High, Medium or Low, name one owner, a role or a team, and give the response as an action that avoids, reduces, shares or accepts the risk. The block orders the risks highest rating first and writes Not yet rated where the rating is empty. Leave an owner or a response empty while it is not known: the cell stays empty, and a column no risk fills is left out. The register reads best with eight risks or fewer. To place risks by likelihood and impact use the two-by-two, and for the risks behind one decision use pros and cons.',
  layout: "grid",
  minimum: { w: "{sizing.riskRegister.minimum.w}" },
  props: {
    risks: items(
      ["risk", "rating", "owner", "response"],
      [
        {
          risk: "Supplier misses dates, so two stores open late",
          rating: "High",
          owner: "Operations",
          response: "Order shelving from a second supplier",
        },
        {
          risk: "Crews quit mid-training, so stores run short",
          rating: "Medium",
          owner: "People",
          response: "Pay a bonus to crews who finish training",
        },
        {
          risk: "The app fails at launch, so orders are lost",
          rating: "Medium",
          owner: "Technology",
          response: "Test the app in two stores for a month first",
        },
        {
          risk: "Sales miss target, so the board delays Benelux",
          rating: "Low",
          owner: "Finance",
          response: "Report sales weekly and agree a fallback in March",
        },
      ],
      { min: 1, max: 12 },
    ),
  },
  variants: [],
  build: ({ risks }, kit) => {
    const unstated = risks.findIndex(({ risk }) => risk.trim() === "")
    if (unstated >= 0)
      throw new BlockPropertyError(
        "risks",
        `risk-register: state risk ${String(unstated + 1)} as an event with its cause and its consequence.`,
      )
    if (risks.length < riskRules.fewest)
      advise("risks", "block-form", "One risk with its response reads better as a statement. Add the other risks.")
    if (risks.length > riskRules.most)
      advise(
        "risks",
        "block-count",
        `${String(risks.length)} risks are more than the ${String(riskRules.most)} a register reads well with. ${advice}`,
      )
    const rated = risks.map((risk) => ({ ...risk, level: levelOf(risk) }))
    const rank = (level: string) => (level === "" ? levels.length : levels.indexOf(level))
    return registerFrame(
      rated.toSorted((a, b) => rank(a.level) - rank(b.level)),
      kit,
    )
  },
  advice,
})
