import type { Px, Text, Theme } from "../model/index.js"
import type { Measure, MeasureLayout, Measured } from "./measure.js"
import type { ShapedParagraph } from "./shaped-runs.js"

const maxCachedParagraphs = 512
const maxCachedParagraphLength = 4096

function paragraphLayoutKey(input: Parameters<MeasureLayout>[0]): string {
  let runs = String(input.runs.length)
  for (const run of input.runs) {
    runs += `\u001e${String(run.range.start)}\u001f${String(run.range.end)}\u001f${run.font}\u001f${run.bold ? "1" : "0"}${run.italic ? "1" : "0"}\u001f${String(run.size)}\u001f${String(run.tracking)}\u001f${run.figures ?? ""}`
  }
  return `${input.locale ?? ""}\u001d${String(input.width)}\u001d${input.emergency ? "1" : "0"}${input.twoLines ? "1" : "0"}${input.pretty ? "1" : "0"}\u001d${runs}\u001d${input.text}`
}

export function cachedLayout(layout: MeasureLayout): MeasureLayout {
  const known = new Map<string, ShapedParagraph>()
  return (input) => {
    if (input.text.length > maxCachedParagraphLength) return layout(input)
    const key = paragraphLayoutKey(input)
    const hit = known.get(key)
    if (hit !== undefined) {
      known.delete(key)
      known.set(key, hit)
      return hit
    }
    const shaped = layout(input)
    if (shaped !== undefined && shaped.pending !== true) {
      if (known.size >= maxCachedParagraphs) {
        const oldest = known.keys().next().value
        if (oldest !== undefined) known.delete(oldest)
      }
      known.set(key, shaped)
    }
    return shaped
  }
}

export function cachedMeasure(measure: Measure): Measure {
  const known = new WeakMap<Text, WeakMap<Theme, Map<Px | null, Measured>>>()
  return (text, theme, width, fit) => {
    if (fit !== undefined) return measure(text, theme, width, fit)
    let themes = known.get(text)
    if (themes === undefined) known.set(text, (themes = new WeakMap()))
    let widthsOf = themes.get(theme)
    if (widthsOf === undefined) themes.set(theme, (widthsOf = new Map()))
    let measured = widthsOf.get(width)
    if (measured === undefined) {
      measured = measure(text, theme, width)
      if (!measured.lines.some((line) => line.pending)) widthsOf.set(width, measured)
    }
    return measured
  }
}
