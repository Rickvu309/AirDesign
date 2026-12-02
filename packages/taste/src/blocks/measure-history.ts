import { BlockPropertyError, keysOf, type Point, counts } from "../block-props.js"
import type { Measure } from "../measure-property.js"
import type { LayoutFrame } from "../block-tree.js"
import type { directions } from "../parts/delta.js"
import type { Kit } from "../parts/define-part.js"
import { digitsOf, shown } from "./chart.js"

const rules = counts({ trendPoints: 3 })
const percent = "%"

export type Change = { readonly size: string; readonly direction: (typeof directions)[number] }

export type History = {
  readonly key: string
  readonly name: string
  readonly group: string
  readonly better: "up" | "down"
  readonly latest: string | undefined
  readonly target: string | undefined
  readonly sincePrevious: Change | undefined
  readonly againstTarget: Change | undefined
  readonly misses: boolean
  readonly trend: readonly (Point | null)[] | undefined
  readonly reference: number | null
}

const changeUnit = (unit: string, size: string) => (unit !== percent ? unit : size === "1" ? " pt" : " pts")

function changeOf(from: number, to: number, digits: number, unit: string): Change {
  const size = Math.abs(to - from).toFixed(digits)
  const moved = Number(size) === 0 ? 0 : Math.sign(to - from)
  return { size: `${size}${changeUnit(unit, size)}`, direction: moved > 0 ? "up" : moved < 0 ? "down" : "flat" }
}

function trendOf(
  values: readonly (number | null)[],
  target: number | null,
  headroom: number,
): { readonly trend: readonly (Point | null)[] | undefined; readonly reference: number | null } {
  const known = values.flatMap((value) => (value === null ? [] : [value]))
  if (known.length < rules.trendPoints) return { trend: undefined, reference: null }
  const levels = target === null ? known : [...known, target]
  const reach = Math.max(...levels) - Math.min(...levels)
  const room = (reach > 0 ? reach : Math.abs(levels[0]!) || 1) * headroom
  const high = Math.max(...levels) + room
  const low = Math.min(...levels) - room
  const down = (value: number) => (high - value) / (high - low)
  const last = values.length - 1
  return {
    trend: values.map((value, at) => (value === null ? null : [at / last, down(value)])),
    reference: target === null ? null : down(target),
  }
}

export function readHistories(
  block: string,
  periods: readonly string[],
  measures: readonly Measure[],
  { drawTarget, headroom }: { readonly drawTarget: boolean; readonly headroom: number },
): readonly History[] {
  const short = measures.find(({ values }) => values.length !== periods.length)
  if (short !== undefined)
    throw new BlockPropertyError(
      "measures",
      `${block}: give ${JSON.stringify(short.name)} one value per period, ${String(periods.length)} values, null where there is no data`,
    )
  const keys = keysOf(measures.map(({ name }) => name))
  return measures.map(({ name, values, unit = "", target = null, better = "up", group = "" }, at) => {
    const digits = digitsOf(target === null ? values : [...values, target])
    const latest = values.at(-1) ?? null
    const previous = values.at(-2) ?? null
    const misses = latest !== null && target !== null && (better === "up" ? latest < target : latest > target)
    return {
      key: keys[at]!,
      name,
      group,
      better,
      latest: latest === null ? undefined : shown(latest, digits, unit),
      target: target === null ? undefined : shown(target, digits, unit),
      sincePrevious: latest === null || previous === null ? undefined : changeOf(previous, latest, digits, unit),
      againstTarget: latest === null || target === null ? undefined : changeOf(target, latest, digits, unit),
      misses,
      ...trendOf(values, drawTarget ? target : null, headroom),
    }
  })
}

const hug = { w: "hug", h: "hug" } as const
const flat = { t: 0, r: 0, b: 0, l: 0 } as const

export function attentionKey(histories: readonly History[], note: string, kit: Kit): LayoutFrame {
  const flagged = histories.some(({ misses }) => misses)
  return {
    type: "frame",
    name: "Key",
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: "{gap.group}", padding: flat, align: "center-left", wrap: true },
    },
    children: [
      ...(flagged
        ? [
            {
              type: "frame",
              name: "Key: misses",
              props: { sizing: hug, layout: { mode: "row", gap: "{space.100}", padding: flat, align: "center-left" } },
              children: [
                kit.part("status-mark", { name: "Key mark", state: "caution" }),
                kit.part("label", { name: "Key words", text: "Misses its target", size: "caption", fit: "hug" }),
              ],
            } satisfies LayoutFrame,
          ]
        : []),
      kit.part("label", { name: "Note", text: note, size: "caption", emphasis: "muted" }),
    ],
  }
}
