import type { Recorded } from "./replay-record.ts"
import type { Finding, Replayed, ReplayedCall } from "./replay-worker.ts"

export const tokensOf = (bytes: number): number => Math.ceil(bytes / 4)

export type Moved = { readonly at: number; readonly tool: string; readonly note: string }

export type Reworded = {
  readonly at: number
  readonly tool: string
  readonly tokens: number
  readonly base: string
  readonly head: string
}

export type Stop =
  | {
      readonly kind: "head"
      readonly at: number
      readonly tool: string
      readonly refused: boolean
      readonly note: string
    }
  | { readonly kind: "base"; readonly at: number; readonly tool: string }
  | { readonly kind: "error"; readonly side: "base" | "head"; readonly note: string }

export type SlideChange = {
  readonly slide: number
  readonly base?: string
  readonly head?: string
  readonly pixels: number
}

export type Compared = {
  readonly name: string
  readonly calls: number
  readonly stop?: Stop
  readonly reworded: readonly Reworded[]
  readonly gained: readonly string[]
  readonly lost: readonly string[]
  readonly slides: readonly SlideChange[]
}

export type PixelCount = (base: string | undefined, head: string | undefined) => number

const noteOf = (call: ReplayedCall): string => {
  try {
    const fields = JSON.parse(call.text) as { note?: unknown; refusal?: unknown }
    if (typeof fields.note === "string") return fields.note
    if (typeof fields.refusal === "string") return fields.refusal
  } catch {}
  return call.text
}

const context = 60

export const changedPart = (base: string, head: string, around = context): { base: string; head: string } => {
  let start = 0
  while (start < base.length && start < head.length && base[start] === head[start]) start++
  let end = 0
  while (
    end < base.length - start &&
    end < head.length - start &&
    base[base.length - 1 - end] === head[head.length - 1 - end]
  )
    end++
  const from = Math.max(0, start - around)
  const cut = (text: string) => {
    const to = Math.min(text.length, text.length - end + around)
    return `${from > 0 ? "..." : ""}${text.slice(from, to)}${to < text.length ? "..." : ""}`
  }
  return { base: cut(base), head: cut(head) }
}

const findingKey = (finding: Finding) => `${finding.code}${finding.node === undefined ? "" : ` at ${finding.node}`}`

const minus = (from: readonly string[], take: readonly string[]): string[] => {
  const left = [...take]
  return from.filter((each) => {
    const at = left.indexOf(each)
    if (at < 0) return true
    left.splice(at, 1)
    return false
  })
}

const findingsOf = (replayed: Replayed): string[] => [
  ...(replayed.findings ?? []).map(findingKey),
  ...Object.entries(replayed.more ?? {}).flatMap(([code, count]) =>
    Array.from({ length: count }, () => `${code} (counted in more)`),
  ),
]

export const compareOne = (recorded: Recorded, base: Replayed, head: Replayed, pixels: PixelCount): Compared => {
  const plain = { name: recorded.name, calls: recorded.calls.length }
  if (base.error !== undefined)
    return {
      ...plain,
      stop: { kind: "error", side: "base", note: base.error },
      reworded: [],
      gained: [],
      lost: [],
      slides: [],
    }
  if (head.error !== undefined)
    return {
      ...plain,
      stop: { kind: "error", side: "head", note: head.error },
      reworded: [],
      gained: [],
      lost: [],
      slides: [],
    }
  const heads = new Map(head.calls.map((call) => [call.at, call]))
  const reworded: Reworded[] = []
  let stop: Stop | undefined
  for (const was of base.calls) {
    const now = heads.get(was.at)
    const tool = was.tool
    if (now === undefined) {
      stop = { kind: "head", at: was.at, tool, refused: true, note: "head gave no answer" }
      break
    }
    if (was.ok !== recorded.calls[was.at]?.ok) {
      stop = { kind: "base", at: was.at, tool }
      break
    }
    if (now.ok !== was.ok) {
      stop = { kind: "head", at: was.at, tool, refused: !now.ok, note: noteOf(now.ok ? was : now) }
      break
    }
    if (now.text !== was.text) {
      const part = changedPart(was.text, now.text)
      reworded.push({ at: was.at, tool, tokens: tokensOf(now.bytes) - tokensOf(was.bytes), ...part })
    }
  }
  if (stop !== undefined) return { ...plain, stop, reworded, gained: [], lost: [], slides: [] }
  const before = findingsOf(base)
  const after = findingsOf(head)
  const slides: SlideChange[] = []
  const count = Math.max(base.pictures?.length ?? 0, head.pictures?.length ?? 0)
  for (let slide = 0; slide < count; slide++) {
    const was = base.pictures?.[slide]
    const now = head.pictures?.[slide]
    const differ = pixels(was, now)
    if (differ > 0)
      slides.push({
        slide: slide + 1,
        ...(was === undefined ? {} : { base: was }),
        ...(now === undefined ? {} : { head: now }),
        pixels: differ,
      })
  }
  return { ...plain, reworded, gained: minus(after, before), lost: minus(before, after), slides }
}

export const verdictOf = (compared: Compared): string => {
  const { stop } = compared
  if (stop?.kind === "head") return `cannot be replayed past call ${stop.at + 1}: needs a paid run`
  if (stop?.kind === "base") return `the recording no longer replays on base past call ${stop.at + 1}: not a verdict`
  if (stop?.kind === "error") return `the replay failed on ${stop.side}: ${stop.note}`
  return compared.reworded.length + compared.gained.length + compared.lost.length + compared.slides.length === 0
    ? "same"
    : "changed: look"
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`

const signed = (count: number) => (count > 0 ? `+${count}` : String(count))

const tally = (items: readonly string[]): string =>
  [...items.reduce((counts, item) => counts.set(item, (counts.get(item) ?? 0) + 1), new Map<string, number>())]
    .toSorted(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([item, count]) => (count === 1 ? item : `${item} x${count}`))
    .join(", ")

const codeOf = (key: string) => key.split(" ")[0]!

const byTool = (reworded: readonly Reworded[]): string =>
  [...new Set(reworded.map((each) => each.tool))]
    .toSorted()
    .map((tool) => {
      const mine = reworded.filter((each) => each.tool === tool)
      return `${tool}: ${mine.length}, ${signed(mine.reduce((sum, each) => sum + each.tokens, 0))} tokens`
    })
    .join("; ")

export type ReplayReport = {
  readonly text: string
  readonly diff: string
  readonly verdict: string
  readonly notCompared: string
}

export const notComparedFile = "not-compared.txt"

export const limitWords =
  "A replay shows what the same calls now do, not what a model would now choose: it never says a change is better. A transcript that stops needs a paid run (pnpm trial run) to say what an agent does next."

const changes = (each: Compared) => each.reworded.length + each.gained.length + each.lost.length + each.slides.length

export const reportOf = (
  compared: readonly Compared[],
  sides: { readonly base: string; readonly head: string },
  sheets: ReadonlyMap<string, string>,
): ReplayReport => {
  const stopped = compared.filter((each) => each.stop?.kind === "head")
  const stale = compared.filter((each) => each.stop !== undefined && each.stop.kind !== "head")
  const followed = compared.filter((each) => each.stop === undefined)
  const changed = compared.filter((each) => each.stop?.kind !== "head" && changes(each) > 0)
  const reworded = compared.flatMap((each) => each.reworded)
  const refused = stopped.filter((each) => each.stop?.kind === "head" && each.stop.refused)
  const accepted = stopped.filter((each) => each.stop?.kind === "head" && !each.stop.refused)
  const redrawn = followed.filter((each) => each.slides.length > 0)
  const gained = followed.flatMap((each) => each.gained.map(codeOf))
  const lost = followed.flatMap((each) => each.lost.map(codeOf))
  const verdict =
    stopped.length > 0
      ? `cannot be replayed past a call in ${plural(stopped.length, "transcript")}: needs a paid run`
      : changed.length > 0
        ? "changed: look"
        : followed.length === 0
          ? `nothing compared: none of the ${plural(compared.length, "transcript")} replays to its end on base`
          : stale.length > 0
            ? `no change in the ${followed.length} of ${plural(compared.length, "transcript")} compared; ${stale.length} could not be compared, so this is no verdict on them`
            : "same"
  const lines = [
    `trial replay: base ${sides.base}, head ${sides.head}`,
    `verdict: ${verdict}`,
    `compared to the end on both sides: ${followed.length} of ${plural(compared.length, "transcript")} (${plural(
      compared.reduce((sum, each) => sum + each.calls, 0),
      "call",
    )}); stopped by the change: ${stopped.length}; not compared: ${stale.length}${
      stale.length === 0 ? "" : ` (no longer replay on base as recorded, named in ${notComparedFile})`
    }`,
    limitWords,
    "",
    `calls newly refused: ${refused.length}; newly accepted: ${accepted.length}`,
    `answers whose words changed: ${reworded.length}, ${signed(reworded.reduce((sum, each) => sum + each.tokens, 0))} tokens in all${
      reworded.length === 0 ? "" : ` (${byTool(reworded)})`
    }${reworded.length === 0 ? "" : "; each in answers.diff"}`,
    `decks whose drawing changed: ${redrawn.length}, ${plural(
      redrawn.reduce((sum, each) => sum + each.slides.length, 0),
      "slide",
    )}`,
    `findings gained: ${gained.length === 0 ? "none" : tally(gained)}`,
    `findings lost: ${lost.length === 0 ? "none" : tally(lost)}`,
  ]
  const detail = compared.filter((each) =>
    stale.includes(each) ? each.reworded.length > 0 : verdictOf(each) !== "same",
  )
  if (detail.length > 0) lines.push("", "by transcript:")
  for (const each of detail) {
    lines.push(`${each.name}: ${verdictOf(each)}`)
    const { stop } = each
    if (stop?.kind === "head")
      lines.push(
        `  call ${stop.at + 1} (${stop.tool}) ${stop.refused ? "newly refused" : "newly accepted"}: ${stop.note}`,
      )
    if (each.reworded.length > 0) {
      const tokens = each.reworded.reduce((sum, call) => sum + call.tokens, 0)
      lines.push(
        `  ${plural(each.reworded.length, "answer")} reworded (${signed(tokens)} tokens): calls ${each.reworded.map((call) => call.at + 1).join(", ")}`,
      )
    }
    if (each.gained.length > 0) lines.push(`  findings gained: ${tally(each.gained)}`)
    if (each.lost.length > 0) lines.push(`  findings lost: ${tally(each.lost)}`)
    if (each.slides.length > 0)
      lines.push(
        `  slides redrawn: ${each.slides.map((slide) => `${slide.slide} (${slide.pixels} px)`).join(", ")}`,
        ...(sheets.has(each.name) ? [`  sheet, base left and head right: ${sheets.get(each.name)}`] : []),
      )
  }
  const diff = compared
    .flatMap((each) =>
      each.reworded.map((call) =>
        [
          `${each.name} call ${call.at + 1} (${call.tool}) ${signed(call.tokens)} tokens`,
          `- ${call.base}`,
          `+ ${call.head}`,
          "",
        ].join("\n"),
      ),
    )
    .join("\n")
  const notCompared = stale.map((each) => `${each.name}: ${verdictOf(each)}\n`).join("")
  return { text: `${lines.join("\n")}\n`, diff, verdict, notCompared }
}
