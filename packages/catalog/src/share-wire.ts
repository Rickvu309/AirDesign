import * as doom from "@airdesign/doom"
import * as z from "zod/v4"

import { newerAnswer, newerFormat } from "./deck-format.js"
import type { WireResult } from "./media-routes.js"
import { readDeckName } from "./deck-name.js"
import { storableText } from "./storable-text.js"
import { type DeckId, deckInput, deckPattern, emailInput, inputRefusal, readInput, recordOf } from "./wire.js"
import { storedPictureInput } from "./stored-picture.js"

export const deckRoles = ["can-view", "can-edit"] as const
export const linkAccesses = ["restricted", "everyone"] as const
export const templateVisibilities = ["restricted", "everyone", "community"] as const
const inviteMails = ["sent", "held"] as const
export const templateScopes = ["mine", "shared", "community"] as const
export const templateLimits = { name: 100, description: 500, tags: 8, tag: 24, page: 60, people: 100 } as const

export type TemplateVisibility = (typeof templateVisibilities)[number]
export type TemplateScope = (typeof templateScopes)[number]

const templateInput = z.string().regex(deckPattern).describe("Template id.")
const handleInput = z
  .string()
  .max(40)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
export const text = (most: number) =>
  z
    .string()
    .refine(storableText)
    .transform((raw) => raw.trim())
    .refine((trimmed) => [...trimmed].length <= most)
const tagInput = text(templateLimits.tag).refine((tag) => tag.length > 0)
const deckNameInput = z.string().transform((raw, ctx) => {
  const name = readDeckName(raw)
  if (name !== undefined) return name
  ctx.issues.push({ code: "custom", message: "deck name", input: raw })
  return z.NEVER
})

const readDeck = readInput(z.strictObject({ deck: deckInput }), inputRefusal)
const readDeckShare = readInput(
  z.strictObject({ deck: deckInput, email: emailInput, role: z.enum(deckRoles) }),
  inputRefusal,
)
const readDeckUnshare = readInput(z.strictObject({ deck: deckInput, email: emailInput }), inputRefusal)
const readDeckLink = readInput(
  z.strictObject({ deck: deckInput, access: z.enum(linkAccesses), role: z.enum(deckRoles) }),
  inputRefusal,
)
const readShared = readInput(z.strictObject({}), inputRefusal)

const readTemplate = readInput(z.strictObject({ template: templateInput }), inputRefusal)
const readTemplateList = readInput(
  z.strictObject({
    scope: z.enum(templateScopes),
    product: z.enum(doom.products).optional(),
    after: templateInput.optional(),
    limit: z.number().int().min(1).max(templateLimits.page).optional(),
  }),
  inputRefusal,
)
const readTemplateVisibility = readInput(
  z.strictObject({ template: templateInput, visibility: z.enum(templateVisibilities) }),
  inputRefusal,
)
const readTemplateEmail = readInput(z.strictObject({ template: templateInput, email: emailInput }), inputRefusal)
const readPublish = readInput(
  z.strictObject({
    template: templateInput,
    name: text(templateLimits.name).optional(),
    description: text(templateLimits.description).optional(),
    tags: z.array(tagInput).max(templateLimits.tags).optional(),
    visibility: z.enum(templateVisibilities).optional(),
  }),
  inputRefusal,
)
const readUse = readInput(z.strictObject({ template: templateInput, name: deckNameInput.optional() }), inputRefusal)
const readMake = readInput(z.strictObject({ deck: deckInput, keepImages: z.boolean() }), inputRefusal)
const readCreator = readInput(z.strictObject({ handle: handleInput }), inputRefusal)

const doomFold = z
  .unknown()
  .transform(doom.readFold)
  .pipe(z.custom<doom.Doom>((fold) => fold !== undefined))

const refusals = z.object({ ok: z.literal(false), refusal: z.string(), resets: z.string().optional() })

function decodeAnswer<Shape extends z.ZodType>(shape: Shape): (raw: unknown) => WireResult<z.infer<Shape>> {
  return (raw) => {
    const stamped = recordOf(raw)
    if (stamped !== undefined && newerFormat(stamped)) return newerAnswer
    const refused = refusals.safeParse(raw)
    if (refused.success) return refused.data as WireResult<z.infer<Shape>>
    const body = recordOf(raw)
    const read = shape.safeParse(raw)
    if (body?.ok !== true || !read.success) return { ok: false, refusal: "payload" }
    return { ...(read.data as object), ok: true } as WireResult<z.infer<Shape>>
  }
}

const deckId = z
  .string()
  .regex(deckPattern)
  .transform((raw) => raw as DeckId)
const when = z.string()

const deckPerson = z.object({
  role: z.enum(["owner", ...deckRoles]),
  name: z.string().nullable(),
  email: z.string().optional(),
  invitedAt: when.optional(),
})
const deckPeople = z.object({
  deck: deckId,
  role: z.enum(["owner", ...deckRoles]),
  link: z.object({ access: z.enum(linkAccesses), role: z.enum(deckRoles) }),
  people: z.array(deckPerson),
  invite: z.enum(inviteMails).optional(),
  present: z.string().nullable().optional(),
})
const sharedDecks = z.object({
  decks: z.array(
    z.object({
      deck: deckId,
      name: z.string(),
      product: z.enum(doom.products).optional(),
      edited: when,
      role: z.enum(deckRoles),
    }),
  ),
})

const themeSummary = z.object({
  fonts: z.object({ heading: z.string(), body: z.string() }).optional(),
  colors: z.record(z.string(), z.string()).optional(),
  size: z.object({ w: z.number(), h: z.number() }).optional(),
  style: z.string().optional(),
})
const templateSummary = z.object({
  template: z.string(),
  name: z.string(),
  description: z.string(),
  tags: z.array(z.string()),
  visibility: z.enum(templateVisibilities),
  author: z.object({ name: z.string(), handle: z.string() }),
  slideCount: z.number(),
  slideOutline: z.array(z.string()),
  themeSummary,
  product: z.enum(doom.products).optional(),
  useCount: z.number(),
  publishedAt: when.nullable(),
  publishedRev: z.number().nullable(),
  mine: z.boolean(),
  deck: deckId.optional(),
  rev: z.number().optional(),
  preview: z.unknown().optional(),
})
const templateOne = z.object({ template: templateSummary })
const templateList = z.object({
  templates: z.array(templateSummary),
  products: z.array(z.enum(doom.products)).optional(),
  next: z.string().optional(),
})
const templatePeople = z.object({
  template: z.string(),
  people: z.array(
    z.object({
      role: z.enum(["owner", "can-use"]),
      name: z.string().nullable(),
      email: z.string(),
      invitedAt: when.optional(),
    }),
  ),
  invite: z.enum(inviteMails).optional(),
})
const templateUsed = z.object({ deck: deckId })
const templatePreview = z.object({
  template: z.string(),
  rev: z.number(),
  fold: doomFold,
})
const creatorProfile = z.object({
  creator: z.object({
    name: z.string(),
    handle: z.string(),
    bio: z.string().nullable(),
    templates: z.number(),
    uses: z.number(),
  }),
  templates: z.array(templateSummary),
})

export type TemplateSummary = z.infer<typeof templateSummary>

export const shareRoutes = {
  people: { path: "/decks/share/people", read: readDeck, result: decodeAnswer(deckPeople) },
  share: { path: "/decks/share/set", read: readDeckShare, result: decodeAnswer(deckPeople) },
  unshare: { path: "/decks/share/remove", read: readDeckUnshare, result: decodeAnswer(deckPeople) },
  link: { path: "/decks/share/link", read: readDeckLink, result: decodeAnswer(deckPeople) },
  shared: { path: "/decks/shared", read: readShared, result: decodeAnswer(sharedDecks) },
} as const

const presentToken = z.string().regex(/^[A-Za-z0-9_-]{22}$/)
const readPresentLink = readInput(z.strictObject({ deck: deckInput, on: z.boolean() }), inputRefusal)
const readPresentToken = readInput(z.strictObject({ token: presentToken }), inputRefusal)
const cardSize = z.literal("card").optional()
const readPresentMedia = readInput(
  z.strictObject({ token: presentToken, sha256: storedPictureInput, size: cardSize }),
  inputRefusal,
)
const presentLink = z.object({ deck: deckId, token: presentToken.nullable() })
const presentShow = z.object({
  name: z.string(),
  rev: z.number(),
  fold: doomFold,
})

export const presentRoutes = {
  link: { path: "/decks/share/present", read: readPresentLink, result: decodeAnswer(presentLink) },
  fold: { path: "/decks/present/fold", read: readPresentToken, result: decodeAnswer(presentShow) },
  media: { path: "/decks/present/media", read: readPresentMedia },
} as const

export function presentPagePath(token: string): string {
  return `/p/${token}`
}

export function presentFoldPath(token: string): string {
  return `${presentRoutes.fold.path}?token=${encodeURIComponent(token)}`
}

const sized = (path: string, card: boolean): string => (card ? `${path}&size=card` : path)

export function presentMediaPath(token: string, sha256: string, card = false): string {
  return sized(
    `${presentRoutes.media.path}?token=${encodeURIComponent(token)}&sha256=${encodeURIComponent(sha256)}`,
    card,
  )
}

const readGuestMedia = readInput(
  z.strictObject({ deck: deckInput, sha256: storedPictureInput, size: cardSize }),
  inputRefusal,
)
const readGuestCardPicture = readInput(
  z.strictObject({ deck: deckInput, rev: z.string().regex(/^\d{1,15}$/) }),
  inputRefusal,
)
const guestCard = z.object({
  name: z.string(),
  rev: z.number(),
  picture: z.object({ width: z.number(), height: z.number() }).nullable(),
})
const guestShow = presentShow.extend({ owner: z.string().nullable(), role: z.enum(deckRoles) })

export const guestRoutes = {
  fold: { path: "/decks/guest/fold", read: readDeck, result: decodeAnswer(guestShow) },
  media: { path: "/decks/guest/media", read: readGuestMedia },
  card: { path: "/decks/guest/card", read: readDeck, result: decodeAnswer(guestCard) },
  cardPicture: { path: "/decks/guest/card/picture", read: readGuestCardPicture },
} as const

export function guestFoldPath(deck: string): string {
  return `${guestRoutes.fold.path}?deck=${encodeURIComponent(deck)}`
}

export function guestMediaPath(deck: string, sha256: string, card = false): string {
  return sized(`${guestRoutes.media.path}?deck=${encodeURIComponent(deck)}&sha256=${encodeURIComponent(sha256)}`, card)
}

export function guestCardPath(deck: string): string {
  return `${guestRoutes.card.path}?deck=${encodeURIComponent(deck)}`
}

export function guestCardPicturePath(deck: string, rev: number): string {
  return `${guestRoutes.cardPicture.path}?deck=${encodeURIComponent(deck)}&rev=${String(rev)}`
}

export const templateRoutes = {
  get: { path: "/templates/get", read: readTemplate, result: decodeAnswer(templateOne) },
  ofDeck: { path: "/templates/of-deck", read: readDeck, result: decodeAnswer(templateOne) },
  make: { path: "/templates/make", read: readMake, result: decodeAnswer(templateOne) },
  list: { path: "/templates/list", read: readTemplateList, result: decodeAnswer(templateList) },
  visibility: { path: "/templates/visibility", read: readTemplateVisibility, result: decodeAnswer(templateOne) },
  people: { path: "/templates/people", read: readTemplate, result: decodeAnswer(templatePeople) },
  share: { path: "/templates/share", read: readTemplateEmail, result: decodeAnswer(templatePeople) },
  unshare: { path: "/templates/unshare", read: readTemplateEmail, result: decodeAnswer(templatePeople) },
  publish: { path: "/templates/publish", read: readPublish, result: decodeAnswer(templateOne) },
  use: { path: "/templates/use", read: readUse, result: decodeAnswer(templateUsed) },
  preview: { path: "/templates/preview", read: readTemplate, result: decodeAnswer(templatePreview) },
  published: { path: "/templates/published", read: readTemplate, result: decodeAnswer(templatePreview) },
} as const

const readTemplateMedia = readInput(
  z.strictObject({ template: templateInput, sha256: storedPictureInput }),
  inputRefusal,
)

export const templateMediaRoute = { path: "/templates/media", read: readTemplateMedia } as const

export function templateMediaPath(template: string, sha256: string, card = false): string {
  return sized(
    `${templateMediaRoute.path}?template=${encodeURIComponent(template)}&sha256=${encodeURIComponent(sha256)}`,
    card,
  )
}

export const creatorRoutes = {
  profile: { path: "/creators/profile", read: readCreator, result: decodeAnswer(creatorProfile) },
} as const

export const sharePaths: readonly string[] = [
  ...Object.values(shareRoutes),
  ...Object.values(templateRoutes),
  ...Object.values(creatorRoutes),
  ...Object.values(presentRoutes),
  ...Object.values(guestRoutes),
  templateMediaRoute,
].map((route) => route.path)
