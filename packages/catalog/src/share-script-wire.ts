import * as z from "zod/v4"

import { deckRoles, linkAccesses, templateLimits, templateVisibilities } from "./share-wire.js"
import { storableText } from "./storable-text.js"
import { templateIdInput } from "./template-script-wire.js"
import { deckInput, emailInput, fieldRefusal, readInput, recordOf } from "./wire.js"

export const shareVerbs = [
  "people",
  "share",
  "unshare",
  "shareLink",
  "templateAccess",
  "publishTemplate",
  "makeTemplate",
  "presentLink",
] as const

export type ShareVerb = (typeof shareVerbs)[number]

const forms = {
  deck: "A deck id. Leave it out to mean the deck this call opened.",
  template: "A template id that templates() answered or a /t/<id> link named.",
  email: "An email address.",
  role: deckRoles.join(", "),
  access: linkAccesses.join(", "),
  visibility: templateVisibilities.join(", "),
  keepImages: "true keeps uploaded pictures; false, the default, swaps them for placeholder frames.",
  name: `1 to ${String(templateLimits.name)} characters.`,
  description: `Up to ${String(templateLimits.description)} characters.`,
  tags: `Up to ${String(templateLimits.tags)} tags of 1 to ${String(templateLimits.tag)} characters.`,
  on: "true answers the deck's present link; false turns it off.",
} as const

type Field = keyof typeof forms

function fieldOf(issues: readonly z.core.$ZodIssue[], raw: unknown) {
  const extra = issues.find((issue) => issue.code === "unrecognized_keys")
  if (extra !== undefined && extra.code === "unrecognized_keys")
    return { ...fieldRefusal, field: String(extra.keys[0]), fault: "unknown" as const }
  const field = issues.find((issue) => issue.path.length > 0)?.path[0]
  if (typeof field !== "string" || !Object.hasOwn(forms, field)) return fieldRefusal
  const fault = Object.hasOwn(recordOf(raw) ?? {}, field) ? ("form" as const) : ("missing" as const)
  return { ...fieldRefusal, field, fault, form: forms[field as Field] }
}

const text = (most: number) =>
  z
    .string()
    .refine(storableText)
    .transform((raw) => raw.trim())
    .refine((trimmed) => [...trimmed].length <= most)

const deck = deckInput.exactOptional()
const template = templateIdInput.exactOptional()

const shareAsks = {
  people: z.strictObject({ deck, template }),
  share: z.strictObject({ deck, template, email: emailInput, role: z.enum(deckRoles).exactOptional() }),
  unshare: z.strictObject({ deck, template, email: emailInput }),
  shareLink: z.strictObject({ deck, access: z.enum(linkAccesses), role: z.enum(deckRoles) }),
  templateAccess: z.strictObject({ template: templateIdInput, visibility: z.enum(templateVisibilities) }),
  makeTemplate: z.strictObject({ deck, keepImages: z.boolean().exactOptional() }),
  presentLink: z.strictObject({ deck, on: z.boolean() }),
  publishTemplate: z.strictObject({
    template: templateIdInput,
    name: text(templateLimits.name)
      .refine((name) => name.length > 0)
      .exactOptional(),
    description: text(templateLimits.description).exactOptional(),
    tags: z
      .array(text(templateLimits.tag).refine((tag) => tag.length > 0))
      .max(templateLimits.tags)
      .exactOptional(),
    visibility: z.enum(templateVisibilities).exactOptional(),
  }),
} as const

const readers: Readonly<Record<ShareVerb, (raw: unknown) => ReturnType<typeof fieldOf> | { readonly ok: true }>> = {
  people: readInput(shareAsks.people, fieldOf),
  share: readInput(shareAsks.share, fieldOf),
  unshare: readInput(shareAsks.unshare, fieldOf),
  shareLink: readInput(shareAsks.shareLink, fieldOf),
  templateAccess: readInput(shareAsks.templateAccess, fieldOf),
  publishTemplate: readInput(shareAsks.publishTemplate, fieldOf),
  makeTemplate: readInput(shareAsks.makeTemplate, fieldOf),
  presentLink: readInput(shareAsks.presentLink, fieldOf),
}

export const shareAskFields: Readonly<Record<ShareVerb, readonly string[]>> = {
  people: Object.keys(shareAsks.people.shape),
  share: Object.keys(shareAsks.share.shape),
  unshare: Object.keys(shareAsks.unshare.shape),
  shareLink: Object.keys(shareAsks.shareLink.shape),
  templateAccess: Object.keys(shareAsks.templateAccess.shape),
  publishTemplate: Object.keys(shareAsks.publishTemplate.shape),
  makeTemplate: Object.keys(shareAsks.makeTemplate.shape),
  presentLink: Object.keys(shareAsks.presentLink.shape),
}

export type ShareAsk = {
  [Verb in ShareVerb]: { readonly verb: Verb } & z.infer<(typeof shareAsks)[Verb]>
}[ShareVerb]

export function readShareAsk(verb: ShareVerb, raw: unknown) {
  const read = readers[verb](raw)
  if (!read.ok) return read
  const { ok: _ok, ...asked } = read
  return { ok: true, ask: { ...asked, verb } as unknown as ShareAsk } as const
}
