import { shareRoutes, templateRoutes } from "@airdesign/catalog"
import { limits } from "@airdesign/doom"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "@/components/ui/toast"
import { templateCopy, templateFileCopy } from "@/copy/template-copy"
import { post } from "@/decks/deck-request"
import {
  deckShare,
  type Listing,
  type ShareActions,
  type ShareState,
  templateShare,
  type DeckPeople,
  type TemplatePeople,
  type TemplateSummary,
} from "@/export/share-state"
import { useOpenProduct } from "@/lib/open-product"
import type { Product } from "@airdesign/doom"

type Loaded =
  | { readonly kind: "deck"; readonly people: DeckPeople }
  | { readonly kind: "template"; readonly template: TemplateSummary; readonly people: TemplatePeople }

type Route<Answer> = { readonly path: string; readonly result: (raw: unknown) => Answer }

async function ask<Answer>(route: Route<Answer>, body: object): Promise<Answer | undefined> {
  try {
    return route.result(await post(route.path, body))
  } catch {
    return undefined
  }
}

async function templateOf(deck: string): Promise<TemplateSummary | undefined> {
  let after: string | undefined
  for (;;) {
    const page = await ask(templateRoutes.list, { scope: "mine", ...(after === undefined ? {} : { after }) })
    if (page === undefined || !page.ok) return undefined
    const found = page.templates.find((template) => template.deck === deck)
    if (found !== undefined || page.next === undefined) return found
    after = page.next
  }
}

async function loadShare(deck: string): Promise<Loaded | undefined> {
  const people = await ask(shareRoutes.people, { deck })
  if (people === undefined || !people.ok) return undefined
  if (people.role !== "owner") return { kind: "deck", people }
  const template = await templateOf(deck)
  if (template === undefined) return { kind: "deck", people }
  const invited = await ask(templateRoutes.people, { template: template.template })
  return invited === undefined || !invited.ok
    ? { kind: "deck", people }
    : { kind: "template", template, people: invited }
}

function refused(product: Product, answer: { readonly ok: boolean; readonly refusal?: string } | undefined) {
  const said = answer?.ok === false ? answer.refusal : undefined
  toast.refusal(
    said === "limit"
      ? templateCopy.shareFull
      : said === "pictures"
        ? templateFileCopy[product].publishPictures
        : templateCopy.shareRefused,
  )
}

export function useShare(deck: string, rev: number, live: boolean, start: { readonly share?: ShareState }) {
  const product = useOpenProduct()
  const enabled = live && start.share === undefined
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [failed, setFailed] = useState(false)
  const held = useRef(loaded)
  const changes = useRef(0)
  useEffect(() => {
    held.current = loaded
  })

  const reload = useCallback(() => {
    if (!enabled) return
    setFailed(false)
    const before = changes.current
    void loadShare(deck).then((next) => {
      if (changes.current !== before) return
      if (next === undefined) setFailed(true)
      else setLoaded(next)
    })
  }, [deck, enabled])

  useEffect(reload, [reload])

  const origin = typeof window === "undefined" ? "" : window.location.origin
  const share: ShareState | null = useMemo(() => {
    if (loaded === null) return null
    return loaded.kind === "deck"
      ? deckShare(loaded.people, origin)
      : templateShare(loaded.template, loaded.people, origin, rev)
  }, [loaded, origin, rev])

  const actions: ShareActions = useMemo(() => {
    const take = (next: Loaded) => {
      changes.current += 1
      setLoaded(next)
    }
    const deckPeople = async (route: Route<ReturnType<typeof shareRoutes.people.result>>, body: object) => {
      const answer = await ask(route, { deck, ...body })
      const now = held.current
      if (answer?.ok === true && answer.invite === "held") toast.refusal(templateCopy.inviteHeld)
      if (answer?.ok !== true || now?.kind !== "deck") {
        refused(product, answer)
        return false
      }
      take({ kind: "deck", people: answer })
      return true
    }
    const templatePeople = async (route: Route<ReturnType<typeof templateRoutes.people.result>>, email: string) => {
      const now = held.current
      if (now?.kind !== "template") return
      const answer = await ask(route, { template: now.template.template, email })
      const after = held.current
      if (answer?.ok === true && answer.invite === "held") toast.refusal(templateCopy.inviteHeld)
      if (answer?.ok === true && after?.kind === "template") take({ ...after, people: answer })
      else refused(product, answer)
    }
    const visibility = async (visibility: TemplateSummary["visibility"]) => {
      const now = held.current
      if (now?.kind !== "template") return false
      const answer = await ask(templateRoutes.visibility, { template: now.template.template, visibility })
      const after = held.current
      if (answer?.ok !== true || after?.kind !== "template") {
        refused(product, answer)
        return false
      }
      take({ ...after, template: answer.template })
      return true
    }
    const publish = async (listing?: Listing & { readonly visibility: "community" }) => {
      const now = held.current
      if (now?.kind !== "template") return false
      const answer = await ask(templateRoutes.publish, {
        template: now.template.template,
        ...(listing === undefined ? {} : listing),
      })
      const after = held.current
      if (answer?.ok !== true || after?.kind !== "template") {
        toast.refusal(
          answer?.ok === false && answer.refusal === "pictures"
            ? templateFileCopy[product].publishPictures
            : answer?.ok === false && answer.refusal === "large"
              ? templateFileCopy[product].publishTooLarge(Math.round(limits.deckBytes / 1_000_000))
              : templateCopy.publishRefused,
        )
        return false
      }
      take({ ...after, template: answer.template })
      return true
    }
    return {
      invite: (email) => {
        const now = held.current
        if (now?.kind === "template") void templatePeople(templateRoutes.share, email)
        else void deckPeople(shareRoutes.share, { email, role: "can-edit" })
      },
      setRole: (email, role) => void deckPeople(shareRoutes.share, { email, role }),
      remove: (email) => {
        const now = held.current
        if (now?.kind === "template") void templatePeople(templateRoutes.unshare, email)
        else void deckPeople(shareRoutes.unshare, { email })
      },
      setAccess: (next) => {
        const now = held.current
        if (now?.kind === "template") void visibility(next)
        else if (now?.kind === "deck") void deckPeople(shareRoutes.link, { access: next, role: now.people.link.role })
      },
      setLinkRole: (role) => {
        const now = held.current
        if (now?.kind === "deck") void deckPeople(shareRoutes.link, { access: now.people.link.access, role })
      },
      setLink: (link) => deckPeople(shareRoutes.link, link),
      publish: (listing) => publish({ ...listing, visibility: "community" }),
      update: () => publish(),
    }
  }, [deck, product])

  return {
    share: start.share ?? share,
    failed: start.share === undefined && share === null && failed,
    actions,
    reload,
  }
}
