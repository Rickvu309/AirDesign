import * as z from "zod/v4"
import { adminCreditHistory } from "./admin-credits.js"
import { adminDataPaths } from "./admin-paths.js"
import { fieldRefusal } from "./wire.js"

export const adminSources = ["sentry", "posthog", "github", "intercom"] as const

function build() {
  function source<Shape extends z.ZodType>(data: Shape) {
    return z.union([
      z.strictObject({ state: z.literal("off"), settings: z.array(z.string().max(80)).max(8) }),
      z.strictObject({ state: z.literal("unreachable") }),
      z.strictObject({ state: z.literal("live"), data, link: link.optional() }),
    ])
  }

  const when = z.iso.datetime()
  const count = z.number().int().nonnegative()
  const nanodollars = z.number().int().nonnegative()
  const link = z
    .string()
    .max(2_000)
    .regex(/^https:\/\//)
  const words = z.string().max(500)

  const viewAsk = z.strictObject({ hideTeam: z.boolean() })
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
    toolCalls: count,
    topTool: z.strictObject({ name: z.string().max(120), share: z.number().min(0).max(1) }).nullable(),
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
  const feedback = z.strictObject({
    at: when,
    email: z.string().max(254),
    words: z.string().max(4_000),
    from: sender,
    issue: z.string().max(200).nullable(),
  })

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
    signedUp: when.nullable(),
    lastActive: when.nullable(),
    decks: count,
    slides: count,
    airaTurns: count,
    airaCost: nanodollars,
    agents: z.array(z.string().max(120)).max(20),
    team: z.boolean(),
  })

  const overview = z.strictObject({
    at: when,
    people: count,
    newPeople: count,
    active: count,
    decks: count,
    newDecks: count,
    connected: count,
    agents: z.array(z.string().max(120)).max(20),
    airaCost: z.strictObject({ month: z.string().regex(/^\d{4}-\d{2}$/), people: nanodollars, all: nanodollars }),
    weeks: z
      .array(z.strictObject({ monday: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), people: count, partial: z.boolean() }))
      .max(6),
    funnel: z.strictObject({ signedUp: count, madeDeck: count, usedAira: count, connected: count }),
    hidden: count,
    needsYou: z.strictObject({ total: count, people: z.array(personNeeds).max(20) }),
    feedback: z.array(feedback).max(20),
  })

  const people = z.strictObject({ people: z.array(person).max(5_000), hidden: count })

  const activity = z.strictObject({
    day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    kind: z.enum(["aira", "edits", "agent", "connected", "decks"]),
    count,
    cost: nanodollars.optional(),
    agent: z.string().max(120).optional(),
  })

  const personView = z.strictObject({
    person,
    credits: count,
    creditHistory: adminCreditHistory(),
    week: z.strictObject({ spent: nanodollars, allowed: nanodollars }),
    agents: z.array(z.strictObject({ name: z.string().max(120), connected: when.nullable() })).max(20),
    activity: z.array(activity).max(200),
    feedback: z.array(feedback).max(20),
  })
  const linear = z.strictObject({ links: z.array(z.strictObject({ issue: z.string().max(200), link })).max(20) })
  const overviewServices = {
    sentry: source(sentryIssues),
    posthog: source(product),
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
    personAsk,
    need,
    personNeeds,
    person,
    overview,
    people,
    personView,
    activity,
    sentryIssues,
    product,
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

export type AdminSource<Data> =
  | { readonly state: "off"; readonly settings: readonly string[] }
  | { readonly state: "unreachable" }
  | { readonly state: "live"; readonly data: Data; readonly link?: string | undefined }
export type AdminPerson = z.infer<Shapes["person"]>
export type AdminNeed = z.infer<Shapes["need"]>
export type AdminPersonNeeds = z.infer<Shapes["personNeeds"]>
export type AdminOverview = z.infer<Shapes["overview"]>
export type AdminPeople = z.infer<Shapes["people"]>
export type AdminPersonView = z.infer<Shapes["personView"]>
export type AdminActivity = z.infer<Shapes["activity"]>
export type AdminSentryIssues = z.infer<Shapes["sentryIssues"]>
export type AdminProduct = z.infer<Shapes["product"]>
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

function readAdminAsk(raw: unknown) {
  const parsed = shapes().viewAsk.safeParse(raw)
  return parsed.success ? { ok: true as const, ...parsed.data } : fieldRefusal
}

function readAdminPersonAsk(raw: unknown) {
  const parsed = shapes().personAsk.safeParse(raw)
  return parsed.success ? { ok: true as const, ...parsed.data, email: parsed.data.email.toLowerCase() } : fieldRefusal
}

export const adminRoutes = {
  overview: { path: adminDataPaths.overview, method: "POST", read: readAdminAsk },
  people: { path: adminDataPaths.people, method: "POST", read: readAdminAsk },
  person: { path: adminDataPaths.person, method: "POST", read: readAdminPersonAsk },
} as const
