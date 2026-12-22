import { advise, BlockPropertyError, filled, list, type Property, text, counts } from "../../../tree/index.js"
import type { Child, LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"
import { groupChart, groupTicks } from "../../../families/plots/index.js"

const rules = counts({ fewest: 2, most: 60, listed: 160, labelled: 4, fields: 4 })
const advice = "Use fewer periods, aggregate to a larger valid trading period, or use a closing-price line."
const flat = { t: 0, r: 0, b: 0, l: 0 }
const shadowBox = {
  x: 0,
  y: 0,
  w: "{sizing.candlestick.shadow}",
  h: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
} as const

type Prices = readonly [open: number, high: number, low: number, close: number]
type Session = readonly [date: string, prices: Prices | null]

const price = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)
const session: Property<Session> = {
  type: '[ISO date "YYYY-MM-DD", [open, high, low, close] or null]',
  default: ["", null],
  accepts: (value): value is Session =>
    Array.isArray(value) &&
    value.length === rules.fewest &&
    typeof value[0] === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value[0]) &&
    (value[1] === null || (Array.isArray(value[1]) && value[1].length === rules.fields && value[1].every(price))),
}

const slideDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })

function periodTicks(count: number) {
  const labels = Math.min(rules.labelled, count)
  return new Set(Array.from({ length: labels }, (_, at) => Math.round((at * (count - 1)) / Math.max(1, labels - 1))))
}

function candle([date, prices]: Session, x: number, kit: Kit): Child[] {
  if (prices === null) return []
  const [open, high, low, close] = prices
  const top = Math.max(open, close)
  const bottom = Math.min(open, close)
  const shadow = (name: string, from: number, to: number, caps: "start" | "end") =>
    kit.part(
      "whisker",
      { name: `${name}: ${date}`, orientation: "vertical", emphasis: "emphasised", caps },
      { box: shadowBox, sizing: { w: "fixed", h: "fill" }, plot: { x, y: [from, to] } },
    )
  return [
    ...(high > top ? [shadow("High", top, high, "end")] : []),
    ...(low < bottom ? [shadow("Low", low, bottom, "start")] : []),
    kit.part(
      "range-bar",
      {
        name: `${open === close ? "Flat" : "Candle"}: ${date}`,
        candle: open === close ? "flat" : close > open ? "rising" : "falling",
      },
      { plot: { x, y: open === close ? open : [bottom, top] } },
    ),
  ]
}

export const candlestick = defineBlock({
  name: "candlestick",
  evidence: ["Opening, high, low and closing prices"],
  purpose: "Show opening, high, low and closing prices for one instrument in trading order.",
  guidance:
    "Name one instrument in the heading and give the trading cadence and dates. Supply trading periods in increasing ISO date order, with one complete price tuple or null per period. Use one currency throughout. Keep missing periods in the list and explain them in `gapNote`. Use `line` for a trend in closing prices alone.",
  layout: "plot",
  minimum: { w: "{sizing.candlestick.minimum.w}", h: "{sizing.candlestick.minimum.h}" },
  props: {
    title: text("Northbank Grid rebounded after mid-June", titleMeaning),
    subtitle: text("Northbank Grid share price, New York market, June 2025, US dollars", subtitleMeaning),
    cadence: filled("Daily, 2–27 June 2025", "the trading cadence and displayed date range"),
    currency: filled("$", "a currency prefix, such as $ or US$"),
    source: sourceProperty,
    gapNote: text(""),
    sessions: list(
      session,
      [
        ["2025-06-02", [52.2, 53.5, 51.7, 53.1]],
        ["2025-06-03", [53.2, 54.1, 52.7, 53.8]],
        ["2025-06-04", [54.0, 54.6, 52.4, 52.8]],
        ["2025-06-05", [52.9, 53.3, 51.3, 51.7]],
        ["2025-06-06", [51.6, 52.0, 50.5, 50.8]],
        ["2025-06-09", [50.5, 51.1, 49.7, 50.0]],
        ["2025-06-10", [50.0, 51.8, 49.8, 51.4]],
        ["2025-06-11", [51.3, 51.6, 49.3, 49.9]],
        ["2025-06-12", [49.7, 50.3, 48.6, 49.1]],
        ["2025-06-13", [48.9, 49.4, 48.2, 48.3]],
        ["2025-06-16", [48.4, 49.8, 48.2, 49.5]],
        ["2025-06-17", [49.6, 51.4, 49.2, 50.9]],
        ["2025-06-18", [50.8, 52.3, 50.5, 51.8]],
        ["2025-06-20", [51.9, 52.4, 50.0, 50.6]],
        ["2025-06-23", [50.8, 52.9, 50.4, 52.6]],
        ["2025-06-24", [52.7, 54.0, 52.4, 53.5]],
        ["2025-06-25", [53.8, 55.7, 53.4, 55.3]],
        ["2025-06-26", [55.1, 55.6, 53.5, 54.0]],
        ["2025-06-27", [54.1, 56.1, 53.8, 55.8]],
      ],
      rules.listed,
      `up to ${String(rules.listed)} trading sessions, 2 to 60 reading best, each ${session.type}. ${advice}`,
    ),
  },
  renamed: { sourceLine: "source" },
  variants: [],
  forms: ["regular", "compact"],
  advice,
  build: ({ title, subtitle, cadence, currency, source, gapNote, sessions }, kit, form) => {
    if (sessions.length === 0) throw new BlockPropertyError("sessions", "Give at least one trading period.")
    if (sessions.length < rules.fewest)
      advise(
        "sessions",
        "block-count",
        "1 trading period is fewer than the 2 a candlestick chart needs to show movement. Add the periods around it, or state the four prices in text.",
      )
    if (sessions.length > rules.most)
      advise(
        "sessions",
        "block-count",
        `${String(sessions.length)} trading periods are more than the ${String(rules.most)} a candlestick chart reads well with. Aggregate to a larger valid trading period, or use a closing-price line.`,
      )
    const opens = sessions.flatMap(([date, prices], at) => {
      const time = Date.parse(date)
      if (
        !Number.isFinite(time) ||
        new Date(time).toISOString().slice(0, date.length) !== date ||
        date <= (sessions[at - 1]?.[0] ?? "")
      )
        throw new BlockPropertyError("sessions", `Give valid, distinct dates in increasing trading order. ${advice}`)
      if (prices === null) return []
      const [open, high, low, close] = prices
      if (low > Math.min(open, close) || high < Math.max(open, close))
        throw new BlockPropertyError(
          "sessions",
          `Give high and low prices that contain the open and close for ${date}. ${advice}`,
        )
      return [low, high]
    })
    if (opens.length === 0)
      throw new BlockPropertyError("sessions", "Give at least one complete price tuple to set the axis.")
    if (opens.length < sessions.length * rules.fewest && gapNote.trim() === "")
      advise(
        "gapNote",
        "block-form",
        "a trading period has no prices, so its place stays empty without a reason. Say in gapNote which prices are unavailable and why.",
      )
    const ticks = groupTicks(opens)
    const tickChoices = form === "regular" ? ticks.at.map((_, at) => at) : [0, ticks.at.length - 1]
    const prices = {
      ...ticks,
      at: tickChoices.map((at) => ticks.at[at]!),
      printed: tickChoices.map((at) => `${currency}${ticks.printed[at]!}`),
    }
    const inset = (ticks.high - ticks.low) * kit.number("{layout.region.candlestick.scaleInset}")
    const labelled = periodTicks(sessions.length)
    const note = [
      "Hollow: closed above open. Filled: closed below open.",
      ...(sessions.some(([, row]) => row !== null && row[0] === row.at(-1)) ? ["Flat: open and close matched."] : []),
      gapNote,
    ]
      .filter(Boolean)
      .join(" ")
    const plot: LayoutFrame = {
      type: "frame",
      name: "Plot",
      props: {
        sizing: { w: "fill", h: "fill" },
        layout: {
          mode: "plot",
          x: { kind: "band", count: sessions.length, share: kit.number("{layout.region.candlestick.bodyShare}") },
          y: { kind: "linear", min: ticks.low - inset, max: ticks.high + inset },
          padding: { ...flat, r: "{space.200}" },
        },
      },
      children: [
        kit.part("value-axis", {
          name: "Price",
          ticks: prices.at.map((at, i) => ({ at, text: prices.printed[i]! })),
          gridlines: "nonzero",
          emphasis: "muted",
        }),
        ...sessions.flatMap((row, x) => candle(row, x, kit)),
        kit.part(
          "time-axis",
          { name: "Trading sessions", mode: "plot" },
          {
            children: [
              kit.part("reference-line", { name: "Baseline" }, { plot: { y: ticks.low } }),
              ...sessions.flatMap(([date], x) =>
                labelled.has(x)
                  ? [
                      kit.part(
                        "label",
                        {
                          name: `Session: ${date}`,
                          text: slideDate.format(new Date(date)),
                          size: "caption",
                          side: "below",
                          fit: "hug",
                        },
                        { plot: { x, y: ticks.low } },
                      ),
                    ]
                  : [],
              ),
            ],
          },
        ),
      ],
    }
    return groupChart(
      "Candlestick",
      { title, subtitle, source },
      {
        type: "frame",
        name: "Trading periods",
        props: {
          sizing: { w: "fill", h: "fill" },
          layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-center" },
        },
        children: [
          plot,
          kit.part("label", {
            name: "Cadence",
            text: cadence,
            size: "caption",
            fit: "hug",
            align: "center",
          }),
        ],
      },
      note,
      kit,
    )
  },
})
