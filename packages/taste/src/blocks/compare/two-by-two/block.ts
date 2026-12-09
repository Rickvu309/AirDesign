import {
  BlockPropertyError,
  choice,
  fixedFacts,
  focusIn,
  type Item,
  items,
  type Property,
  rampFill,
  type RampFill,
  rampSteps,
  text,
} from "../../../tree/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import type { Kit } from "../../../parts/index.js"
import { type Child, columnFrame, gridFrame, type LayoutProps, originBox, rowFrame } from "../../../tree/index.js"

const quadrants = ["Top left", "Top right", "Bottom left", "Bottom right"]
const looks = {
  regular: { inset: "{space.400}", action: "regular" },
  compact: { inset: "{inset.text}", action: "small" },
} as const

type Quadrant = Item<"action" | "members", "value" | "share">
type Cell = NonNullable<LayoutProps["cell"]>
type Token = `{${string}}`
type Measured = { readonly side: number; readonly share: number | undefined }

const quadrantItems = items(
  ["action", "members"],
  [
    { action: "Partner", members: "Poland" },
    { action: "Invest", members: "Nordics\nBenelux" },
    { action: "Exit", members: "Baltics" },
    { action: "Harvest", members: "Germany" },
  ],
  { min: 4, max: 4 },
  ["value", "share"],
)
const asText = (raw: unknown): unknown =>
  Array.isArray(raw)
    ? raw.map((each: unknown) =>
        typeof each === "object" && each !== null && !Array.isArray(each)
          ? Object.fromEntries(
              Object.entries(each).map(([field, said]) => [
                field,
                (field === "value" || field === "share") && typeof said === "number" ? String(said) : said,
              ]),
            )
          : each,
      )
    : raw
const quadrantList: Property<readonly Quadrant[]> = {
  ...quadrantItems,
  type: quadrantItems.type.replace("in text", "in text, value and share also as numbers"),
  accepts: (raw): raw is readonly Quadrant[] => quadrantItems.accepts(asText(raw)),
}

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `two-by-two: ${note}`)
}

function measuresOf(given: readonly Quadrant[], parts: string): readonly Measured[] | undefined {
  const said = given.map(({ value }) => String(value ?? "").trim())
  if (said.every((each) => each === "")) {
    if (given.some(({ share }) => String(share ?? "").trim() !== ""))
      refuse("quadrants", "a share splits a quadrant's value; give every quadrant its value")
    return undefined
  }
  const values = said.map((each, at) => {
    const value = Number(each.replace(/%$/u, ""))
    if (each === "" || !Number.isFinite(value) || value < 0)
      refuse("quadrants", `give all four quadrants a value of 0 or more, or none; ${quadrants[at]!} has "${each}"`)
    return value
  })
  const most = Math.max(...values)
  if (most === 0) refuse("quadrants", "at least one quadrant needs a value above 0")
  const shares = given.map(({ share }, at) => {
    const each = String(share ?? "").trim()
    if (each === "") return undefined
    const value = Number(each.replace(/%$/u, ""))
    if (!Number.isFinite(value) || value < 0 || value > fixedFacts.percentPerWhole)
      refuse("quadrants", `${quadrants[at]!} share is "${each}"; give the upper part's share of the value, 0 to 100`)
    return value
  })
  if (shares.some((each) => each !== undefined) && partNames(parts).length !== 2)
    refuse("parts", 'name the lower and upper part of each split, such as "SaaS, AI"')
  return values.map((value, at) => ({ side: Math.sqrt(value / most), share: shares[at] }))
}

const groupColor = (at: number, count: number): RampFill => {
  const last = rampSteps.length - 1
  return rampFill("sequential", rampSteps[last - Math.round((at * last) / Math.max(1, count - 1))]!)
}

const partNames = (parts: string) =>
  parts
    .split(",")
    .map((each) => each.trim())
    .filter((each) => each !== "")

type Look = { readonly lit: boolean; readonly ramp: RampFill | undefined }

const leastOf = (kit: Kit) => kit.number("{layout.region.twoByTwo.leastShare}")

function markOf(kit: Kit, key: string, share: number | undefined, { lit, ramp }: Look, spot: Cell): Child {
  const least = leastOf(kit)
  if (share === undefined)
    return kit.part(
      "segment",
      ramp === undefined
        ? { name: `${key} value`, emphasis: lit ? "emphasised" : "default", shade: "dark" }
        : { name: `${key} value`, ramp },
      { sizing: { w: "fill", h: "fill" }, cell: spot },
    )
  return gridFrame(
    `${key} value`,
    {
      sizing: { w: "fill", h: "fill" },
      columns: [{ fr: 1 }],
      rows: [{ fr: Math.max(least, share) }, { fr: Math.max(least, fixedFacts.percentPerWhole - share) }],
      cell: spot,
    },
    [
      kit.part(
        "segment",
        { name: `${key} upper`, emphasis: "emphasised" },
        { sizing: { w: "fill", h: "fill" }, cell: { row: 0, col: 0 } },
      ),
      kit.part(
        "segment",
        { name: `${key} lower`, shade: "light" },
        { sizing: { w: "fill", h: "fill" }, cell: { row: 1, col: 0 } },
      ),
    ],
  )
}

function valueCell(
  kit: Kit,
  at: number,
  { side, share }: Measured,
  {
    look,
    inset,
    column,
    said,
    wordShare,
  }: { look: Look; inset: Token; column: boolean; said: readonly Child[]; wordShare: number },
): Child {
  const top = at < 2
  const left = at % 2 === 0
  const key = quadrants[at]!
  const fr = (value: number) => ({ fr: Math.max(leastOf(kit), value) })
  const columnWidth = kit.number("{layout.region.twoByTwo.columnShare}")
  const gap = { px: kit.number("{gap.related}") }
  const area = 1 - wordShare
  const columns = column
    ? [fr(1 - columnWidth), gap, fr(columnWidth)]
    : left
      ? [fr(wordShare), gap, fr(area * (1 - side)), fr(area * side)]
      : [fr(area * side), fr(area * (1 - side)), gap, fr(wordShare)]
  const height = column ? side * side : side
  const rows = column || top ? [fr(1 - height), fr(height)] : [fr(height), fr(1 - height)]
  const last = columns.length - 1
  const wordsAt = column || left ? 0 : last
  const markAt = { row: column || top ? 1 : 0, col: column || left ? last : 0 }
  return kit.part(
    "cell",
    { role: "quadrant", name: key },
    {
      sizing: { w: "fill", h: "fill" },
      cell: { row: top ? 0 : 1, col: left ? 0 : 1 },
      layout: {
        mode: "grid",
        columns,
        rows,
        gap: 0,
        padding: column
          ? { t: inset, r: inset, b: inset, l: inset }
          : { t: top ? inset : 0, r: left ? 0 : inset, b: top ? 0 : inset, l: left ? inset : 0 },
      },
      children: [
        columnFrame(
          `${key} words`,
          {
            sizing: { w: "fill", h: "fill" },
            gap: "{gap.related}",
            align: "top-left",
            padding: column || top ? { t: 0, r: 0, b: 0, l: 0 } : { t: inset, r: 0, b: 0, l: 0 },
            cell: { row: 0, col: wordsAt, rowSpan: 2 },
          },
          said,
        ),
        markOf(kit, key, share, look, markAt),
      ],
    },
  )
}

function measuredQuadrants(
  kit: Kit,
  given: readonly Quadrant[],
  measures: readonly Measured[],
  {
    lit,
    labels,
    inset,
    size,
    column,
    colors,
  }: {
    lit: string
    labels: readonly string[]
    inset: Token
    size: "regular" | "small"
    column: boolean
    colors: ReadonlyMap<string, RampFill> | undefined
  },
): Child {
  const said = (at: number) => [
    kit.part("header", { name: `Action: ${labels[at]!}`, text: given[at]!.action, size }),
    ...(given[at]!.members.trim() === ""
      ? []
      : [kit.part("caption", { name: `Members: ${labels[at]!}`, text: given[at]!.members })]),
  ]
  const look = (at: number): Look => ({ lit: given[at]!.action === lit, ramp: colors?.get(given[at]!.action) })
  const longest = Math.max(...given.flatMap(({ action }) => action.split(/\s+/u).map((word) => word.length)))
  const wordShare = Math.min(
    kit.number("{layout.region.twoByTwo.wordShare.most}"),
    Math.max(
      kit.number("{layout.region.twoByTwo.wordShare.least}"),
      longest / kit.number("{layout.region.twoByTwo.wordShare.charsPerShare}"),
    ),
  )
  return gridFrame(
    "Quadrants",
    {
      sizing: { w: "fill", h: "fill" },
      columns: [{ fr: 1 }, { fr: 1 }],
      rows: [{ fr: 1 }, { fr: 1 }],
      gap: "{space.200}",
      padding: { t: "{space.100}", r: 0, b: "{space.200}", l: "{space.200}" },
    },
    measures.map((each, at) => valueCell(kit, at, each, { look: look(at), inset, column, said: said(at), wordShare })),
  )
}

export const twoByTwo = defineBlock({
  name: "two-by-two",
  evidence: ["Two or three measures that position each item"],
  purpose: "Sort by two criteria, or chart a value in each quadrant as an area or column.",
  guidance:
    'Name each quadrant by the action it calls for. Give quadrants in reading order and put the priority action at top right. Name the ends of each axis in yLow, yHigh, xLow and xHigh when they are its rows and columns. A quadrant can also chart its own value, such as an illustrative pool: give all four quadrants a value. A value only sizes its mark and is never printed. Each value is an area, the four meeting at the centre; set mark to column for a column standing in each quadrant instead. Quadrants that share an action share a colour, with a key. To stack two parts in each value, give share, the upper part\'s percent, and name the lower and upper part in parts, such as "SaaS, AI". Put notes and lists beside the block. A narrow box uses smaller type.',
  layout: "grid",
  minimum: {
    regular: { w: "{sizing.twoByTwo.minimum.regular.w}", h: "{sizing.twoByTwo.minimum.regular.h}" },
    compact: { w: "{sizing.twoByTwo.minimum.compact.w}", h: "{sizing.twoByTwo.minimum.compact.h}" },
  },
  props: {
    title: text("", titleMeaning),
    yAxis: text("Market growth"),
    xAxis: text("Our share today"),
    yLow: text(""),
    yHigh: text(""),
    xLow: text(""),
    xHigh: text(""),
    quadrants: quadrantList,
    parts: text(""),
    mark: choice(["area", "column"], "area"),
    focus: text("Invest"),
  },
  variants: [],
  forms: ["regular", "compact"],
  build: ({ title, yAxis, xAxis, yLow, yHigh, xLow, xHigh, quadrants: given, parts, mark, focus }, kit, form) => {
    const { inset, action: size } = looks[form]
    const actions = given.map(({ action }) => action)
    const lit = focusIn("two-by-two", focus, actions)
    const labels = given.map(({ action, members }) =>
      actions.indexOf(action) === actions.lastIndexOf(action)
        ? action
        : `${action} (${members.replace(/\s+/gu, " ").trim()})`,
    )
    const measures = measuresOf(given, parts)
    const groups = [...new Set(actions)]
    const colors =
      measures !== undefined && measures.every(({ share }) => share === undefined) && groups.length < actions.length
        ? new Map(groups.map((group, at) => [group, groupColor(at, groups.length)]))
        : undefined
    const yEnds = [yHigh, yLow].some((each) => each.trim() !== "")
    const xEnds = [xLow, xHigh].some((each) => each.trim() !== "")
    const titled = title.trim() !== ""
    const up = kit.part("label", { name: "Y name", text: yAxis, size: "small", emphasis: "muted" })
    const field =
      measures === undefined
        ? gridFrame(
            "Quadrants",
            {
              sizing: { w: "fill", h: "fill" },
              columns: [{ fr: 1 }, { fr: 1 }],
              rows: [{ fr: 1 }, { fr: 1 }],
              gap: "{space.200}",
              padding: {
                ...(titled ? { t: "{space.050}", b: "{space.050}" } : { t: "{space.100}", b: "{space.200}" }),
                r: 0,
                l: "{space.200}",
              },
            },
            given.map(({ action, members }, at) =>
              kit.part(
                "cell",
                {
                  role: "quadrant",
                  name: quadrants[at] ?? "",
                  emphasis: action === lit ? "emphasised" : "default",
                },
                {
                  sizing: { w: "fill", h: "fill" },
                  cell: { row: Math.floor(at / 2), col: at % 2 },
                  layout: {
                    mode: "column",
                    gap: "{gap.related}",
                    padding: { t: inset, r: inset, b: inset, l: inset },
                    align: "top-left",
                  },
                  children: [
                    kit.part("header", { name: `Action: ${labels[at]!}`, text: action, size }),
                    kit.part("caption", { name: `Members: ${labels[at]!}`, text: members }),
                  ],
                },
              ),
            ),
          )
        : measuredQuadrants(kit, given, measures, { lit, labels, inset, size, column: mark === "column", colors })
    const end = (name: string, said: string, align: "left" | "center", cell: { row: number; col: number }) =>
      columnFrame(
        name,
        { sizing: { w: "fill", h: "fill" }, align: align === "left" ? "center-left" : "top-center", cell },
        [
          kit.part(
            "label",
            { name: `${name} words`, text: said, size: "small", align },
            { sizing: { w: "fill", h: "hug" } },
          ),
        ],
      )
    const ended = yEnds || xEnds
    const fieldAt = yEnds ? 2 : 1
    const endShare = kit.number("{layout.region.twoByTwo.endShare}")
    const chart: Child = !ended
      ? columnFrame("Chart", { sizing: { w: "fill", h: "fill" } }, [
          rowFrame("Upper", { sizing: { w: "fill", h: "fill" } }, [
            kit.part("axis", { name: "Y axis", direction: "up" }),
            field,
          ]),
          kit.part("axis", { name: "X axis", direction: "right" }),
        ])
      : gridFrame(
          "Chart",
          {
            sizing: { w: "fill", h: "fill" },
            columns: [...(yEnds ? [{ fr: endShare }] : []), "hug" as const, { fr: yEnds ? 1 - endShare : 1 }],
            rows: [{ fr: 1 }, "hug", ...(xEnds ? ["hug" as const] : [])],
          },
          [
            ...(yEnds
              ? [
                  gridFrame(
                    "Y ends",
                    {
                      sizing: { w: "fill", h: "fill" },
                      columns: [{ fr: 1 }],
                      rows: [{ fr: 1 }, { fr: 1 }],
                      cell: { row: 0, col: 0 },
                    },
                    [end("Y high", yHigh, "left", { row: 0, col: 0 }), end("Y low", yLow, "left", { row: 1, col: 0 })],
                  ),
                ]
              : []),
            kit.part("axis", { name: "Y axis", direction: "up" }, { cell: { row: 0, col: fieldAt - 1 } }),
            { ...field, props: { ...field.props, cell: { row: 0, col: fieldAt } } },
            kit.part(
              "axis",
              { name: "X axis", direction: "right" },
              { cell: { row: 1, col: fieldAt - 1, colSpan: 2 } },
            ),
            ...(xEnds
              ? [
                  gridFrame(
                    "X ends",
                    {
                      sizing: { w: "fill", h: "hug" },
                      columns: [{ fr: 1 }, { fr: 1 }],
                      rows: ["hug"],
                      padding: { t: 0, r: 0, b: 0, l: "{space.200}" },
                      cell: { row: 2, col: fieldAt },
                    },
                    [
                      end("X low", xLow, "center", { row: 0, col: 0 }),
                      end("X high", xHigh, "center", { row: 0, col: 1 }),
                    ],
                  ),
                ]
              : []),
          ],
        )
    const key =
      colors !== undefined
        ? [
            kit.part(
              "legend",
              {
                name: "Key",
                entries: [...colors].map(([words, ramp]) => ({ part: "segment", words, props: { ramp } })),
              },
              { sizing: { w: "hug", h: "hug" } },
            ),
          ]
        : measures?.some(({ share }) => share !== undefined) === true
          ? [
              kit.part(
                "legend",
                {
                  name: "Key",
                  entries: partNames(parts).map((words, at) => ({
                    part: "segment",
                    words,
                    props: at === 0 ? { shade: "light" } : { emphasis: "emphasised" },
                  })),
                },
                { sizing: { w: "hug", h: "hug" } },
              ),
            ]
          : []
    const matrix = columnFrame(
      "Matrix",
      {
        sizing: { w: "fill", h: "fill", ...(yEnds ? {} : { maxW: "{layout.region.matrix.field.w}" }) },
        gap: titled ? "{space.100}" : "{gap.related}",
      },
      [
        !titled
          ? up
          : columnFrame("Heading", { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}" }, [
              kit.part("header", { name: "Title", text: title, size }),
              up,
            ]),
        chart,
        kit.part("label", { name: "X name", text: xAxis, size: "small", emphasis: "muted", align: "right" }),
        ...key,
      ],
    )
    return columnFrame(
      "Two by two",
      {
        box: originBox("{layout.region.matrix.w}", "{layout.region.body.h}"),
        sizing: { w: "fixed", h: "fixed" },
        align: "top-center",
      },
      [matrix],
    )
  },
})
