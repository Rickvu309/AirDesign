import { shareRoutes, templateRoutes } from "@airdesign/catalog"
import { useEffect, useState } from "react"
import { toast } from "@/components/ui/toast"
import { templateCopy, type GeneralAccess } from "@/copy/template-copy"
import { post, postSignedOutQuiet } from "@/decks/deck-request"

async function madeTemplateDeck(deck: string, keepImages: boolean): Promise<string | undefined> {
  try {
    const made = templateRoutes.make.result(await post(templateRoutes.make.path, { deck, keepImages }))
    return made.ok ? made.template.deck : undefined
  } catch {
    return undefined
  }
}

export function useMakeTemplate(open: (deck: string) => void = (deck) => window.location.assign(`/s/${deck}`)) {
  const [making, setMaking] = useState(false)
  async function make(deck: string, keepImages = false) {
    if (making) return
    setMaking(true)
    const made = await madeTemplateDeck(deck, keepImages)
    if (made === undefined) {
      setMaking(false)
      toast.refusal(templateCopy.makeTemplateFailed)
      return
    }
    open(made)
  }
  return { making, make }
}

export type DeckTemplate = { readonly templateAccess?: GeneralAccess; readonly canMakeTemplate?: boolean }

export function useDeckTemplate(deck: string | null, known?: GeneralAccess): DeckTemplate {
  const [found, setFound] = useState<DeckTemplate>(() => ({
    ...(known === undefined ? {} : { templateAccess: known }),
    ...(deck === null ? {} : { canMakeTemplate: false }),
  }))
  useEffect(() => {
    if (deck === null) return
    let current = true
    void Promise.all([
      postSignedOutQuiet(shareRoutes.people.path, { deck }),
      postSignedOutQuiet(templateRoutes.ofDeck.path, { deck }),
    ])
      .then(([people, template]) => {
        const role = shareRoutes.people.result(people)
        const of = templateRoutes.ofDeck.result(template)
        const templateAccess = known ?? (of.ok ? of.template.visibility : undefined)
        if (current)
          setFound({
            ...(templateAccess === undefined ? {} : { templateAccess }),
            canMakeTemplate: role.ok && role.role === "owner",
          })
      })
      .catch(() => undefined)
    return () => {
      current = false
    }
  }, [deck, known])
  return found
}
