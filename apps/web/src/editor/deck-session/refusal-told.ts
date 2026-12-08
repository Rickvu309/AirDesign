import * as doom from "@airdesign/doom"
import type { DoomDeck } from "@airdesign/live"
import { toast } from "@/components/ui/toast"
import { refusalCopy } from "@/copy/editor-copy"
import { slideListCopy } from "@/copy/slide-list-copy"
import { blockName, detachedBlocks } from "./block-link"
import { tellDetach, type DetachTell } from "./detach-told"

export function refusalText(view: doom.Doom, refusal: doom.Refusal): string {
  switch (refusal.refused) {
    case "limit":
      if (refusal.node !== undefined) return refusalCopy.tooLarge
      return doom.slidesOf(view).length >= doom.limits.slides
        ? slideListCopy.slideLimit(doom.limits.slides)
        : refusalCopy.layerLimit(doom.limits.elements)
    case "last-slide":
      return slideListCopy.lastSlide
    case "cycle":
      return refusalCopy.cycle
    case "stale":
      return refusalCopy.stale
    default:
      return refusalCopy.refused
  }
}

export const tellRefusal = (text: string) => toast.refusal(text, { id: "edit-refused" })

export function toldDeck(
  deck: DoomDeck,
  tell: (text: string) => void = tellRefusal,
  detach: DetachTell = tellDetach,
): DoomDeck {
  const told = (refusal: doom.Refusal) => tell(refusalText(deck.view(), refusal))
  let shown: { readonly step: string | undefined } | null = null
  const hide = () => {
    if (shown === null) return
    shown = null
    detach.hide()
  }
  const wrapped: DoomDeck = {
    ...deck,
    push(writes, options) {
      const before = deck.view()
      const pushed = deck.push(writes, options)
      if (!pushed.ok) {
        told(pushed.refused)
        return pushed
      }
      if ("unchanged" in pushed) return pushed
      const step = options?.step
      if (shown !== null && (step === undefined || shown.step !== step)) hide()
      const [cut] = detachedBlocks(before, deck.view(), writes)
      if (cut !== undefined) {
        shown = { step }
        detach.show(blockName(before, cut), () => {
          hide()
          wrapped.undo()
        })
      }
      return pushed
    },
    undo() {
      hide()
      const turned = deck.undo()
      if (!turned.ok && turned.reason === "refused") told(turned.refused)
      if (!turned.ok && turned.reason === "changed") tell(refusalCopy.undoChanged)
      return turned
    },
    redo() {
      hide()
      const turned = deck.redo()
      if (!turned.ok && turned.reason === "refused") told(turned.refused)
      if (!turned.ok && turned.reason === "changed") tell(refusalCopy.redoChanged)
      return turned
    },
  }
  return wrapped
}
