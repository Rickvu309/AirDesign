import { BlockPropertyError, choice, keysOf, text, counts } from "../../../block-props.js"
import type { Child } from "../../../block-tree.js"
import { type TargetRow, targetRows } from "../../../target-rows-property.js"
import {
  chartFrame,
  digitsOf,
  focusMeaning,
  lit,
  plotLabelHeight,
  shown,
  suffixMeaning,
  titleMeaning,
} from "../../../families/charts/chart.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { sourceProperty } from "../../../families/charts/source-line.js"

const rules = counts({ fewest: 2, most: 25 })
const none = { t: 0, r: 0, b: 0, l: 0 } as const
const block = "target against actual"
const noValue = "n/a"
const noTarget = "no target"
const orders = ["gap", "given"] as const

const subtitleMeaning =
  'text naming the measure, scope, period and unit, and "lower is better" when it is, such as "Sales against target by region, FY26, $M"'

const complete = ([, actual, target]: TargetRow) => actual !== null && target !== null
const gapOf = ([, actual, target]: TargetRow) => (actual ?? 0) - (target ?? 0)

function ordered(rows: readonly TargetRow[], order: (typeof orders)[number]): readonly TargetRow[] {
  if (order === "given") return rows
  return [...rows.filter(complete).toSorted((a, b) => gapOf(b) - gapOf(a)), ...rows.filter((row) => !complete(row))]
}

function refused(rows: readonly TargetRow[]) {
  if (rows.length < rules.fewest)
    throw new BlockPropertyError(
      "rows",
      `${block}: one value against one target is a single figure. Show it with the KPI block and a delta, or a progress bar.`,
    )
  if (rows.length > rules.most)
    throw new BlockPropertyError(
      "rows",
      `${block}: you gave ${String(rows.length)} items and the chart reads with at most ${String(rules.most)}. Split them into groups, one chart each.`,
    )
  const below = rows.find(([, actual, target]) => (actual ?? 0) < 0 || (target ?? 0) < 0)
  if (below !== undefined)
    throw new BlockPropertyError(
      "rows",
      `${block}: ${JSON.stringify(below[0])} is below zero, and every bar starts at zero. Show gains and shortfalls against a reference with the variance chart.`,
    )
  if (rows.every(([, , target]) => target === null))
    throw new BlockPropertyError(
      "rows",
      `${block}: give a target for at least one item. Values with no targets belong in the bar block.`,
    )
}

export const targetAgainstActual = defineBlock({
  name: "target-against-actual",
  evidence: ["One figure and its benchmark or limits", "Two readings for each group"],
  purpose: "Show performance against plan, item by item.",
  guidance:
    'Give each item its actual and its target in one unit. Leave the actual null when there is no figure yet and the target null when the item has none. When every item shares one target, it draws as one line with the target named. Name the marks in target, such as Plan, Budget or Benchmark. For a measure where lower is better, say "lower is better" in the subtitle. To show only the gaps, use the variance chart.',
  layout: "plot",
  minimum: (_props, form) => ({
    w: "{sizing.targetAgainstActual.minimum.w}",
    h: form === "legend" ? "{sizing.targetAgainstActual.minimum.h}" : "{sizing.targetAgainstActual.directMinimum.h}",
  }),
  props: {
    title: text("Three of six regions missed their sales target; the South fell $9M short", titleMeaning),
    subtitle: text("Sales against target by region, FY26, $M", subtitleMeaning),
    rows: targetRows([
      ["South", 31, 40],
      ["North", 48, 45],
      ["Central", 35, 36],
      ["East", 39, 38],
      ["West", 44, 42],
      ["Coast", 28, 32],
    ]),
    actual: text("Actual", "the name for the bars, such as Actual or FY26"),
    target: text("Target", "the name for the marks, such as Target, Plan, Budget or Benchmark"),
    focus: text("South", focusMeaning),
    order: choice(orders, "gap"),
    suffix: text("", suffixMeaning),
    source: sourceProperty,
  },
  variants: [],
  forms: ["default", "legend"],
  build: ({ source, title, subtitle, rows: given, actual, target, focus, order, suffix }, kit, form) => {
    const reach = kit.number("{layout.region.targetAgainstActual.markReach}")
    refused(given)
    const rows = ordered(given, order)
    const light = lit(
      block,
      rows.map(([name, value]) => [name, value] as const),
      focus,
    )
    const keys = keysOf(given.map(([name]) => name))
    const keyAt = (at: number) => keys[given.indexOf(rows[at]!)]!
    const digits = digitsOf(given.flatMap(([, value, aim]) => [value, aim]))
    const said = (value: number) => shown(value, digits, suffix)
    const first = given[0]![2]
    const shared = given.every(([, , aim]) => aim !== null && aim === first) ? first : null
    const top = Math.max(0, ...given.flatMap(([, value, aim]) => [value ?? 0, aim ?? 0]))
    const domain = top > 0 ? top : 1
    const width = kit.number("{layout.region.body.w}")
    const pitch = plotLabelHeight(kit) / rows.length
    const barShare = kit.number("{chart.barShare}")
    const barMax = kit.number("{chart.barMax}")
    const markHalfSpan = (reach * barMax) / barShare
    const labelReach = Math.min(reach, markHalfSpan / pitch)
    const markMax = Math.min(2 * markHalfSpan, barMax + kit.number("{space.200}"))
    const targetWords = shared === null ? target : `${target} (${said(shared)})`
    const valueGap = kit.number("{part.value-label.gap}")
    const nameRoom = Math.min(
      kit.number("{layout.region.barNames.w}"),
      Math.max(...rows.map(([name]) => kit.labelSize(name).w)),
    )
    const valueRoom = Math.max(
      ...rows.map(
        ([, value, aim]) =>
          kit.labelSize(value === null ? noValue : aim === null ? `${said(value)}, ${noTarget}` : said(value)).w,
      ),
    )
    const plotRoom =
      kit.number("{sizing.targetAgainstActual.minimum.w}") - nameRoom - valueRoom - kit.number("{gap.group}")
    const thinnest =
      (kit.number("{sizing.targetAgainstActual.directMinimum.h}") * plotLabelHeight(kit)) /
      kit.number("{layout.region.body.h}") /
      rows.length
    const aims = rows.flatMap(([, value, aim], y) => (value === null || aim === null ? [] : [{ aim, y }]))
    const aimed = (words: string) =>
      thinnest - Math.min(thinnest * barShare, barMax) / 2 - markMax / 2 >= kit.labelSize(words).h + valueGap
    const atAim = (aim: number, y: number) => ({
      plot: { x: aim, y, align: "bottom-center" as const, offset: { x: 0, y: -markMax / 2 - valueGap } },
    })
    const valued =
      form !== "legend" &&
      shared === null &&
      aims.length > 0 &&
      aims.every(({ aim }, at) => aimed(at === 0 ? `${target} ${said(aim)}` : said(aim)))
    const targetEntry = {
      part: "target-mark",
      words: targetWords,
      key: target,
      props: { orientation: "vertical" },
    } as const
    const { key: legend, labels } = valued
      ? kit.legendNames(
          [targetEntry],
          [
            [
              {
                place: atAim(aims[0]!.aim, aims[0]!.y),
                text: `${target} ${said(aims[0]!.aim)}`,
                w: width,
                h: thinnest,
              },
            ],
          ],
        )
      : kit.legendNames(
          [
            {
              part: "bar",
              words: actual,
              props: { emphasis: focus === "" ? "default" : "muted", orientation: "horizontal" },
            },
            { part: "target-mark", words: targetWords, key: target, props: { orientation: "vertical" } },
          ],
          form === "legend"
            ? []
            : rows.map(([name, value, aim], y) => {
                if (value === null || value === 0 || aim === null) return []
                const before = Math.min(value, aim)
                const after = value - before
                const center = before >= after ? before / 2 : before + after / 2
                const clearance = (Math.abs(center - aim) / domain) * width
                return [
                  {
                    place: { plot: { x: center, y } },
                    side: "inside",
                    on: light.mark(name) === "muted" ? "page" : "accent",
                    w: clearance,
                    h: Math.min(pitch * barShare, barMax),
                  },
                  {
                    place: { plot: { x: aim, y: y - (shared === null ? labelReach : reach) } },
                    side: "above",
                    w: clearance,
                    h: pitch,
                  },
                ]
              }),
        )
    const aimValues: readonly Child[] = valued
      ? aims
          .slice(1)
          .map(({ aim, y }) =>
            kit.part(
              "threshold-label",
              { name: `Target value: ${keyAt(y)}`, text: said(aim), treatment: "direct", side: "none" },
              atAim(aim, y),
            ),
          )
      : []
    const marks: readonly Child[] = rows.flatMap(([name, value, aim], i) => {
      const key = keyAt(i)
      const valueText = value === null ? noValue : aim === null ? `${said(value)}, ${noTarget}` : said(value)
      const coversTarget =
        value !== null &&
        aim !== null &&
        aim > value &&
        ((aim - value) / domain) * plotRoom <= kit.labelSize(valueText).w + 2 * valueGap
      return [
        kit.part(
          "label",
          { name: `Name: ${key}`, text: name, size: "caption", side: "left" },
          { plot: { x: 0, y: i }, sizing: { w: "hug", h: "hug", maxW: "{layout.region.barNames.w}" } },
        ),
        ...(value === null || value === 0
          ? []
          : [
              kit.part(
                "bar",
                { name: `Bar: ${key}`, emphasis: light.mark(name), orientation: "horizontal" },
                { plot: { x: [0, value], y: i } },
              ),
            ]),
        ...(aim === null || shared !== null
          ? []
          : [
              kit.part(
                "target-mark",
                { name: `Target: ${key}`, orientation: "vertical" },
                { plot: { x: aim, y: [i - reach, i + reach] }, sizing: { w: "fixed", h: "fill", maxH: markMax } },
              ),
            ]),
        kit.part(
          "value-label",
          {
            name: `Value: ${key}`,
            text: valueText,
            emphasis: light.value([name, value]),
            side: "right",
          },
          { plot: { x: coversTarget ? aim : (value ?? aim ?? 0), y: i } },
        ),
      ]
    })
    const line =
      shared === null
        ? []
        : [kit.part("target-mark", { name: "Target line", orientation: "vertical" }, { plot: { x: shared } })]
    return chartFrame(
      "Target against actual",
      "{layout.region.body.w}",
      { title, subtitle, source },
      {
        type: "frame",
        name: "Chart",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "column", gap: "{gap.group}", padding: none, align: "top-left" },
        },
        children: [
          ...(legend === undefined ? [] : [legend]),
          {
            type: "frame",
            name: "Plot",
            props: {
              sizing: { w: "fill", h: "fill" },
              layout: {
                mode: "plot",
                x: { kind: "linear", min: 0, max: domain },
                y: { kind: "band", count: rows.length, share: "{chart.barShare}", max: "{chart.barMax}" },
                padding: none,
              },
            },
            children: [
              ...marks,
              ...line,
              ...labels,
              ...aimValues,
              kit.part("value-axis", {
                side: "left",
                at: 0,
                ticks: [],
                baseline: "default",
                baselineName: "Zero line",
                baselineAlign: "before",
              }),
            ],
          },
        ],
      },
      kit,
    )
  },
  advice: "Split the items into groups, one chart each.",
})
