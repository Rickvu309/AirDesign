import * as z from "zod/v4"
import { readAdminAiraAsk } from "./admin-aira.js"
import { adminCreditHistory } from "./admin-credits.js"
import { adminFeedbackItem } from "./admin-feedback.js"
import { readAdminHealthAsk } from "./admin-health.js"
import { adminDataPaths } from "./admin-paths.js"
import { adminDefaultPeriod, adminPeriods } from "./admin-period.js"
import { adminPeriodShape } from "./admin-shapes.js"
import { adminLink, adminSource as source } from "./admin-source.js"
import type { ExportFormat } from "./export-file.js"
import { adminReturning } from "./admin-returning.js"
import { adminWaitingLists } from "./admin-waitlist.js"
import { fieldRefusal } from "./wire.js"

const formatNames = { pdf: "pdf", pptx: "pptx", png: "png" } as const satisfies {
  [Format in ExportFormat]: Format
}

export const adminStages = ["new", "active", "quiet", "never-started"] as const
export const adminSources = ["sentry", "posthog", "github", "intercom"] as const

function build() {
  const when = z.iso.datetime()
  const count = z.number().int().nonnegative()
  const nanodollars = z.number().int().nonnegative()
  const link = adminLink()
  const words = z.string().max(500)

  const viewAsk = z.strictObject({ hideTeam: z.boolean() })
  const periodAsk = viewAsk.extend({ days: z.literal(adminPeriods).default(adminDefaultPeriod) })
  const personAsk = z.strictObject({ hideTeam: z.boolean(), email: z.string().min(3).max(254) })

  const sentryIssue = z.strictObject({
    title: words,
    where: words,
    project: z.string().max(120),
    events: count,
    people: count,
    seen: when,
    fresh: z.boolean(),
    link,
  })
  const sentryIssues = z.strictObject({ unresolved: count, issues: z.array(sentryIssue).max(20) })

  const product = z.strictObject({
    exports: count,
    formats: z.array(z.strictObject({ format: z.enum(formatNames), count })).max(3),
    toolCalls: count,
    topTool: z.strictObject({ name: z.string().max(120), share: z.number().min(0).max(1) }).nullable(),
  })

  const visits = z.strictObject({
    total: count,
    sites: z.array(z.strictObject({ site: z.string().max(120).nullable(), visits: count })).max(5),
    pages: z.array(z.strictObject({ page: z.string().max(200), visits: count })).max(5),
  })

  const shipping = z.strictObject({
    deploy: z.strictObject({ at: when, title: words, ok: z.boolean(), link }).nullable(),
    checks: z.strictObject({ passed: count, total: count, link }).nullable(),
  })

  const conversation = z.strictObject({ at: when, title: words, link })
  const conversations = z.strictObject({ open: count, conversations: z.array(conversation).max(20) })

  const replay = z.strictObject({ at: when, seconds: count, link })
  const personProduct = z.strictObject({
    replays: z.array(replay).max(20),
    events: z.array(z.strictObject({ at: when, event: z.string().max(120) })).max(50),
  })

  const sender = z.enum(["person", "agent"])
  const feedback = adminFeedbackItem()

  const need = z.union([
    z.strictObject({ kind: z.literal("feedback"), at: when, words, from: sender, count }),
    z.strictObject({ kind: z.literal("aira-failed"), at: when, count }),
    z.strictObject({ kind: z.literal("allowance"), spent: nanodollars, allowed: nanodollars, credits: count }),
    z.strictObject({ kind: z.literal("never-started"), at: when }),
    z.strictObject({ kind: z.literal("quiet"), at: when, days: count }),
  ])
  const personNeeds = z.strictObject({
    email: z.string().max(254),
    name: z.string().max(200),
    needs: z.array(need).min(1).max(5),
  })

  const person = z.strictObject({
    email: z.string().max(254),
    name: z.string().max(200),
    stage: z.enum(adminStages),
    signedUp: when.nullable(),
    lastActive: when.nullable(),
    activeDays: count,
    decks: count,
    slides: count,
    airaTurns: count,
    airaCost: nanodollars,
    agents: z.array(z.string().max(120)).max(20),
    team: z.boolean(),
  })

  const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  const mostBars = 31
  const figure = z.strictObject({
    value: count,
    before: count.nullable(),
    people: count,
    line: z.array(count).max(mostBars),
  })
  const bar = z.strictObject({
    from: day,
    to: day,
    partial: z.boolean(),
    people: count,
    who: z.array(z.strictObject({ email: z.string().max(254), name: z.string().max(200) })).max(50),
  })

  const overview = z.strictObject({
    at: when,
    people: count,
    decks: count,
    connected: count,
    agents: z.array(z.string().max(120)).max(20),
    period: adminPeriodShape(),
    figures: z.strictObject({
      signedUp: figure,
      active: figure,
      madeDecks: figure,
      connected: figure,
      airaCost: figure,
    }),
    airaCostWithTeam: nanodollars,
    bars: z.array(bar).max(mostBars),
    funnel: z.strictObject({ signedUp: count, madeDeck: count, usedAira: count, connected: count, undated: count }),
    hideTeam: z.boolean(),
    hidden: count,
    needsYou: z.strictObject({ total: count, people: z.array(personNeeds).max(20) }),
    openFeedback: count,
    feedback: z.array(feedback).max(20),
    returning: adminReturning(),
  })

  const people = z.strictObject({ people: z.array(person).max(5_000), hidden: count })

  const activity = z.strictObject({
    day,
    kind: z.enum(["aira", "edits", "agent", "connected", "decks"]),
    count,
    cost: nanodollars.optional(),
    agent: z.string().max(120).optional(),
  })

  const personView = z.strictObject({
    person,
    credits: count,
    creditHistory: adminCreditHistory(),
    waiting: adminWaitingLists(),
    week: z.strictObject({ spent: nanodollars, allowed: nanodollars }),
    agents: z.array(z.strictObject({ name: z.string().max(120), connected: when.nullable() })).max(20),
    activity: z.array(activity).max(200),
    feedback: z.array(feedback).max(20),
  })
  const linear = z.strictObject({ links: z.array(z.strictObject({ issue: z.string().max(200), link })).max(400) })
  const overviewServices = {
    sentry: source(sentryIssues),
    posthog: source(product),
    visits: source(visits),
    github: source(shipping),
    intercom: source(conversations),
    linear,
  }
  const personServices = {
    sentry: source(sentryIssues),
    posthog: source(personProduct),
    intercom: source(conversations),
    linear,
  }
  return {
    viewAsk,
    periodAsk,
    personAsk,
    need,
    personNeeds,
    person,
    figure,
    bar,
    overview,
    people,
    personView,
    activity,
    sentryIssues,
    product,
    visits,
    shipping,
    conversations,
    personProduct,
    overviewServices,
    personServices,
  }
}

let built: ReturnType<typeof build> | undefined
const shapes = () => (built ??= build())
type Shapes = ReturnType<typeof build>

export type AdminStage = (typeof adminStages)[number]
export type AdminPerson = z.infer<Shapes["person"]>
export type AdminNeed = z.infer<Shapes["need"]>
export type AdminPersonNeeds = z.infer<Shapes["personNeeds"]>
export type AdminFigure = z.infer<Shapes["figure"]>
export type AdminBar = z.infer<Shapes["bar"]>
export type AdminOverview = z.infer<Shapes["overview"]>
export type AdminPeople = z.infer<Shapes["people"]>
export type AdminPersonView = z.infer<Shapes["personView"]>
export type AdminActivity = z.infer<Shapes["activity"]>
export type AdminSentryIssues = z.infer<Shapes["sentryIssues"]>
export type AdminProduct = z.infer<Shapes["product"]>
export type AdminVisits = z.infer<Shapes["visits"]>
export type AdminShipping = z.infer<Shapes["shipping"]>
export type AdminConversations = z.infer<Shapes["conversations"]>
export type AdminPersonProduct = z.infer<Shapes["personProduct"]>

export const adminServiceShapes = () => ({ overview: shapes().overviewServices, person: shapes().personServices })

function reader<Shape extends z.ZodType>(shape: Shape) {
  return (raw: unknown): z.infer<Shape> | undefined => {
    const parsed = shape.safeParse(raw)
    return parsed.success ? parsed.data : undefined
  }
}

export const readAdminOverview = (raw: unknown) => reader(shapes().overview)(raw)
export const readAdminPeople = (raw: unknown) => reader(shapes().people)(raw)
export const readAdminPerson = (raw: unknown) => reader(shapes().personView)(raw)

function readAdminPeriodAsk(raw: unknown) {
  const parsed = shapes().periodAsk.safeParse(raw)
  return parsed.success ? { ok: true as const, ...parsed.data } : fieldRefusal
}

function readAdminAsk(raw: unknown) {
  const parsed = shapes().viewAsk.safeParse(raw)
  return parsed.success ? { ok: true as const, ...parsed.data } : fieldRefusal
}

function readAdminPersonAsk(raw: unknown) {
  const parsed = shapes().personAsk.safeParse(raw)
  return parsed.success ? { ok: true as const, ...parsed.data, email: parsed.data.email.toLowerCase() } : fieldRefusal
}

export const adminRoutes = {
  overview: { path: adminDataPaths.overview, method: "POST", read: readAdminPeriodAsk },
  agents: { path: adminDataPaths.agents, method: "POST", read: readAdminPeriodAsk },
  people: { path: adminDataPaths.people, method: "POST", read: readAdminAsk },
  waitlist: { path: adminDataPaths.waitlist, method: "POST", read: readAdminAsk },
  feedback: { path: adminDataPaths.feedback, method: "POST", read: readAdminAsk },
  changes: { path: adminDataPaths.changes, method: "POST", read: readAdminAsk },
  person: { path: adminDataPaths.person, method: "POST", read: readAdminPersonAsk },
  aira: { path: adminDataPaths.aira, method: "POST", read: readAdminAiraAsk },
  health: { path: adminDataPaths.health, method: "POST", read: readAdminHealthAsk },
} as const
