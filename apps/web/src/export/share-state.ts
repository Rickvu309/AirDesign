import type { shareRoutes, templateRoutes } from "@airdesign/catalog"
import type { GeneralAccess } from "@/copy/template-copy"

type Answered<Route extends { readonly result: (raw: unknown) => { readonly ok: boolean } }> = Extract<
  ReturnType<Route["result"]>,
  { readonly ok: true }
>

export type DeckPeople = Answered<typeof shareRoutes.people>
export type TemplatePeople = Answered<typeof templateRoutes.people>
export type TemplateSummary = Answered<typeof templateRoutes.get>["template"]

export type ShareTab = "share" | "export"

type ShareMode = "deck" | "template"

export type DeckRole = "can-view" | "can-edit"

export type DeckLink = { readonly access: "restricted" | "everyone"; readonly role: DeckRole }

export type SharedPerson = {
  readonly key: string
  readonly email?: string
  readonly name?: string
  readonly role: "owner" | DeckRole | "can-use" | "invited"
  readonly you?: boolean
}

export type Listing = {
  readonly name: string
  readonly description: string
  readonly tags: readonly string[]
}

export type ShareState = Listing & {
  readonly key: string
  readonly mode: ShareMode
  readonly manage: boolean
  readonly access: GeneralAccess
  readonly deckLinkRole?: DeckRole
  readonly people: readonly SharedPerson[]
  readonly unpublished?: boolean
  readonly linkUrl: string
  readonly makingTemplate?: boolean
}

export type ShareActions = {
  readonly invite: (email: string) => void
  readonly setRole: (email: string, role: DeckRole) => void
  readonly remove: (email: string) => void
  readonly setAccess: (access: Exclude<GeneralAccess, "community">) => void
  readonly setLinkRole: (role: DeckRole) => void
  readonly setLink: (link: DeckLink) => Promise<boolean>
  readonly publish: (listing: Listing) => Promise<boolean>
  readonly update: () => Promise<boolean>
}

export const quietShareActions: ShareActions = {
  invite: () => undefined,
  setRole: () => undefined,
  remove: () => undefined,
  setAccess: () => undefined,
  setLinkRole: () => undefined,
  setLink: async () => true,
  publish: async () => true,
  update: async () => true,
}

const named = (name: string | null) => (name === null || name.trim() === "" ? {} : { name })

export function deckShare(answer: DeckPeople, origin: string): ShareState {
  const manage = answer.role === "owner"
  const people = answer.people.map((person, at): SharedPerson => {
    const role = person.role === "owner" ? "owner" : person.role
    return {
      key: person.email ?? `${role}-${String(at)}`,
      role,
      ...named(person.name),
      ...(person.email === undefined ? {} : { email: person.email }),
      ...(manage && role === "owner" ? { you: true } : {}),
    }
  })
  return {
    key: `deck:${answer.deck}`,
    mode: "deck",
    manage,
    access: answer.link.access,
    deckLinkRole: answer.link.role,
    people,
    name: "",
    description: "",
    tags: [],
    linkUrl: `${origin}/s/${answer.deck}`,
  }
}

export function unpublished(template: Pick<TemplateSummary, "publishedRev">, rev: number): boolean {
  return template.publishedRev === null || rev > template.publishedRev
}

export function templateShare(
  template: TemplateSummary,
  people: TemplatePeople,
  origin: string,
  rev: number,
): ShareState {
  return {
    key: `template:${template.template}`,
    mode: "template",
    manage: template.mine,
    access: template.visibility,
    people: people.people.map((person): SharedPerson => ({
      key: person.email,
      email: person.email,
      ...named(person.name),
      role: person.role === "owner" ? "owner" : person.name === null ? "invited" : "can-use",
      ...(person.role === "owner" ? { you: true } : {}),
    })),
    name: template.name,
    description: template.description,
    tags: template.tags,
    unpublished: unpublished(template, rev),
    linkUrl: `${origin}/t/${template.template}`,
  }
}
