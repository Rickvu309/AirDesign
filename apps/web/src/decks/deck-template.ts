import { productDefaults, shareRoutes, templateRoutes } from "@airdesign/catalog"
import { limits, type Product } from "@airdesign/doom"
import { useEffect, useState } from "react"
import { toast } from "@/components/ui/toast"
import { resetsWhen } from "@/aira/aira-usage"
import { productCopy, usageLimitBodyOn } from "@/copy/product-copy"
import { type GeneralAccess, templateCopy, templateFileCopy } from "@/copy/template-copy"
import { post, postSignedOutQuiet } from "@/decks/deck-request"

async function madeTemplateDeck(
  deck: string,
  product: Product,
  keepImages: boolean,
): Promise<string | { readonly words: string }> {
  try {
    const made = templateRoutes.make.result(await post(templateRoutes.make.path, { deck, keepImages }))
    if (made.ok && made.template.deck !== undefined) return made.template.deck
    if (!made.ok && made.refusal === "nested") return { words: templateFileCopy[product].nestedTooDeep(limits.depth) }
    if (!made.ok && made.refusal === "large")
      return { words: templateFileCopy[product].tooLarge(Math.round(limits.deckBytes / 1_000_000)) }
    if (!made.ok && "resets" in made && typeof made.resets === "string")
      return { words: `${productCopy.usageLimitTitle}. ${usageLimitBodyOn(resetsWhen(made.resets))}` }
  } catch {
    return { words: templateCopy.makeTemplateFailed }
  }
  return { words: templateCopy.makeTemplateFailed }
}

export function useMakeTemplate(open: (deck: string) => void = (deck) => window.location.assign(`/s/${deck}`)) {
  const [making, setMaking] = useState(false)
  async function make(deck: string, product: Product, keepImages: boolean = productDefaults[product].templateImages) {
    if (making) return
    setMaking(true)
    const made = await madeTemplateDeck(deck, product, keepImages)
    if (typeof made !== "string") {
      setMaking(false)
      toast.refusal(made.words)
      return
    }
    open(made)
  }
  return { making, make }
}

type DeckTemplate = { readonly templateAccess?: GeneralAccess; readonly canMakeTemplate?: boolean }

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
