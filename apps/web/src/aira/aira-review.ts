import {
  airaScreenshotBytes,
  airaScreenshotCap,
  screenshotBytes,
  screenshotType,
  type ReviewRequest,
  type Run,
} from "@airdesign/catalog"
import { fieldsOf } from "@/lib/fields-of"
import type { AiraEvent } from "@/aira/aira-loop"
import { nextTurn } from "@/aira/aira-turn"

export type CaptureReview = (input: {
  readonly groups: readonly (readonly string[])[]
  readonly bytesPerImage: number
  readonly signal: AbortSignal
}) => Promise<readonly string[] | undefined>

export function reviewRows(run: Run) {
  return run.rows.flatMap(({ key, title, state, slide }) =>
    state === "done" && slide !== undefined ? [{ key, title, slide }] : [],
  )
}

export async function reviewRequest({
  run,
  rows,
  capture,
  signal,
}: {
  readonly run: Run
  readonly rows: ReturnType<typeof reviewRows>
  readonly capture: CaptureReview
  readonly signal: AbortSignal
}): Promise<ReviewRequest | undefined> {
  if (rows.length === 0 || signal.aborted) return undefined
  const groups: (typeof rows)[] = []
  const slidesPerImage = Math.ceil(rows.length / airaScreenshotCap)
  for (let at = 0; at < rows.length; at += slidesPerImage) groups.push(rows.slice(at, at + slidesPerImage))
  const bytesPerImage = Math.min(screenshotBytes, Math.floor(airaScreenshotBytes / groups.length))
  let stop: () => void = () => {}
  const stopped = new Promise<undefined>((resolve) => {
    stop = () => resolve(undefined)
  })
  signal.addEventListener("abort", stop, { once: true })
  const images = await Promise.race([
    capture({ groups: groups.map((group) => group.map(({ slide }) => slide)), bytesPerImage, signal }),
    stopped,
  ]).finally(() => signal.removeEventListener("abort", stop))
  if (signal.aborted || images?.length !== groups.length) return undefined
  const batches: ReviewRequest["batches"][number][] = []
  for (const [index, group] of groups.entries()) {
    const data = images[index]
    if (data === undefined || data.length === 0 || data.length > bytesPerImage) return undefined
    batches.push({
      keys: group.map(({ key }) => key),
      image: { type: "image", source: { type: "base64", media_type: screenshotType, data } },
    })
  }
  return { brief: run.brief, rows: run.rows.map(({ key, title }) => ({ key, title })), batches }
}

export function reviewFindings(text: string, rows: ReviewRequest["rows"]) {
  const json = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/i.exec(text)?.[1] ?? text
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return undefined
  }
  const report = fieldsOf(raw)
  if (report === undefined) return undefined
  const findings = new Map<string, readonly string[]>()
  for (const { key } of rows) {
    if (!Object.hasOwn(report, key)) continue
    const faults = report[key]
    if (!Array.isArray(faults) || !faults.every((fault) => typeof fault === "string")) return undefined
    const lines = [...new Set(faults.map((fault) => fault.trim().replace(/\s+/g, " ").slice(0, 80)).filter(Boolean))]
    if (lines.length > 0) findings.set(key, lines.slice(0, 2))
  }
  return findings
}

export function reviewInstructions(findings: NonNullable<ReturnType<typeof reviewFindings>>): string {
  const lines = [...findings].map(([key, faults]) => `${key}: ${faults.join(" / ")}`)
  return ["The slide reviewer found these faults. Fix and re-check these rows, then finish.", ...lines].join("\n")
}

export async function reviewSlides({
  run,
  rows,
  capture,
  send,
  ask,
  deck,
  signal,
  update,
}: {
  readonly run: Run
  readonly rows: ReturnType<typeof reviewRows>
  readonly capture: CaptureReview
  readonly send: typeof fetch
  readonly ask: string
  readonly deck: string
  readonly signal: AbortSignal
  readonly update: (event: AiraEvent) => void
}) {
  update({ type: "review-start", slides: rows.length })
  const review = await reviewRequest({ run, rows, capture, signal }).catch(() => undefined)
  if (review === undefined) return { kind: "ended", end: signal.aborted ? "stopped" : "failed" } as const
  const reply = await nextTurn(send, ask, deck, { review }, signal)
  if (reply.kind === "ended") return reply
  const text = reply.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("")
  const findings = reply.stop === "end_turn" ? reviewFindings(text, rows) : undefined
  if (findings === undefined) return { kind: "ended", end: "failed", usage: reply.usage } as const
  return { kind: "reviewed", findings, usage: reply.usage } as const
}
