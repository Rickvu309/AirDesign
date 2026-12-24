import { products } from "@airdesign/doom"
import * as z from "zod/v4"
import { noteLength } from "./credits-routes.js"

export const timelineDays = 90
export const timelineLimit = 2_000

function build() {
  const at = z.iso.datetime()
  const until = at
  const count = z.number().int().positive()
  const agent = z.string().max(120)
  const words = z.string().max(500)
  const link = z
    .string()
    .max(2_000)
    .regex(/^https:\/\//)
  const shared = z.literal(true).optional()
  const entry = z.union([
    z.strictObject({ kind: z.literal("signed up"), at }),
    z.strictObject({ kind: z.literal("files"), at, until, count, product: z.enum(products) }),
    z.strictObject({ kind: z.literal("edits"), at, until, count, files: count, shared }),
    z.strictObject({ kind: z.literal("agent"), at, until, count, files: count, agent, shared }),
    z.strictObject({
      kind: z.literal("aira"),
      at,
      until,
      count,
      outcome: z.enum(["finished", "failed", "cut short", "running"]),
      cost: z.number().int().nonnegative(),
    }),
    z.strictObject({ kind: z.literal("connected"), at, agent }),
    z.strictObject({ kind: z.literal("disconnected"), at, agent }),
    z.strictObject({
      kind: z.literal("credits"),
      at,
      change: z.enum(["added", "taken back", "reset"]),
      cents: z.number().int(),
      note: z.string().max(noteLength).optional(),
      by: z.string().max(254).optional(),
    }),
    z.strictObject({
      kind: z.literal("feedback"),
      at,
      text: z.string().max(4_000),
      sender: z.enum(["person", "agent"]),
      link: link.nullable(),
      issue: z.string().max(200).optional(),
      handled: z.strictObject({ at, by: z.string().max(254) }).optional(),
    }),
    z.strictObject({ kind: z.literal("did"), at, what: z.enum(["exported", "reached the Aira limit"]) }),
    z.strictObject({ kind: z.literal("error"), at, until, count, title: words, project: z.string().max(120), link }),
    z.strictObject({ kind: z.literal("replay"), at, seconds: z.number().int().nonnegative(), link }),
    z.strictObject({ kind: z.literal("support"), at, title: words, link }),
  ])
  return z.strictObject({ since: at, now: at, cut: z.boolean(), entries: z.array(entry).max(timelineLimit) })
}

let built: ReturnType<typeof build> | undefined

export const adminTimelineShape = () => (built ??= build())
export type AdminTimeline = z.infer<ReturnType<typeof build>>
export type AdminTimelineEntry = AdminTimeline["entries"][number]

function linkedEntry(entry: AdminTimelineEntry, links: ReadonlyMap<string, string>): AdminTimelineEntry {
  if (entry.kind !== "feedback" || entry.issue === undefined) return entry
  const { issue, ...rest } = entry
  return { ...rest, link: links.get(issue) ?? null }
}

export function joinTimeline(
  timeline: AdminTimeline,
  told: readonly AdminTimelineEntry[],
  links: ReadonlyMap<string, string>,
): AdminTimeline {
  const known = told.filter((entry) => entry.at >= timeline.since)
  return {
    ...timeline,
    entries: [...timeline.entries, ...known]
      .map((entry) => linkedEntry(entry, links))
      .sort((a, b) => b.at.localeCompare(a.at)),
  }
}
