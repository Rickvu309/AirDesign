import * as doom from "@airdesign/doom"
import type { DoomDeck } from "@airdesign/live"
import { blocksOnDeck, loadBlocks, unloadedBlocks } from "@airdesign/taste/browser"
import { toast } from "@/components/ui/toast"
import { designCopy } from "@/copy/design-copy"
import { refusalCopy, refusalFileCopy } from "@/copy/editor-copy"
import { slideListCopy } from "@/copy/slide-list-copy"
import { blockName, detachedBlocks, unlinkedBlocks } from "./block-link"
import { cancelHeld, stepBackToHeld, stepOverHeld } from "./held-undo"
import { tellDetach, type DetachTell } from "./detach-told"

export function refusalText(view: doom.Doom, refusal: doom.Refusal): string {
  const product = doom.deckProduct(view)
  if (refusal.expect?.code === "content-room" && refusal.node !== undefined)
    return refusalCopy.contentRoom(blockName(view, refusal.node))
  switch (refusal.refused) {
    case "limit":
      if (refusal.field === "account") return refusalCopy.accountFull
      if (refusal.field === "size") return refusalFileCopy[product].sizeFull
      if (refusal.expect?.code === "text-paragraphs") return refusalCopy.textTooLong(refusal.expect.max, "paragraphs")
      if (refusal.expect?.code === "text-spans") return refusalCopy.textTooLong(refusal.expect.max, "changes of style")
      if (refusal.expect?.code === "layer-depth") return refusalCopy.nestedTooDeep(refusal.expect.max)
      if (refusal.node !== undefined) return refusalCopy.tooLarge
      return doom.slidesOf(view).length >= doom.limits.slides
        ? slideListCopy[product].slideLimit(doom.limits.slides)
        : refusalFileCopy[product].layerLimit(doom.limits.elements)
    case "last-slide":
      return slideListCopy[product].lastSlide
    case "cycle":
      return refusalCopy.cycle
    case "stale":
      return refusalFileCopy[product].stale
    default:
      return refusalCopy.refused
  }
}

export const tellRefusal = (text: string) => toast.refusal(text, { id: "edit-refused" })

export function toldDeck(
  deck: DoomDeck,
  tell: (text: string) => void = tellRefusal,
  detach: DetachTell = tellDetach,
  turnedFrom: (client: DoomDeck, turned: { readonly before: doom.Doom; readonly once: string }) => void = () => {},
): DoomDeck {
  const told = (refusal: doom.Refusal) => tell(refusalText(deck.view(), refusal))
  let shown: { readonly step: string | undefined } | null = null
  let stepped: string | undefined
  const hide = () => {
    if (shown === null) return
    shown = null
    detach.hide()
  }
  const failed = <T>(run: () => T): T => {
    try {
      return run()
    } catch (error) {
      const waiting = unloadedBlocks(blocksOnDeck(deck.view()))
      tell(waiting.length === 0 ? refusalCopy.refused : designCopy.themeBlocksPending)
      if (waiting.length > 0) void loadBlocks(waiting).catch(() => undefined)
      throw error
    }
  }
  const turnedOver = (turn: () => ReturnType<DoomDeck["undo"]>, changed: string) => {
    hide()
    const before = deck.view()
    const turned = failed(turn)
    if (!turned.ok && turned.reason === "refused") told(turned.refused)
    if (!turned.ok && turned.reason === "changed") tell(changed)
    const [name] = turned.ok ? unlinkedBlocks(before, deck.view()) : []
    if (name !== undefined) detach.unlinked?.(name, doom.deckProduct(before))
    if (turned.ok) turnedFrom(wrapped, { before, once: turned.once })
    return turned
  }
  const takeBack = () => {
    stepped = undefined
    const turned = turnedOver(() => deck.undo(), refusalCopy.undoChanged)
    if (turned.ok || turned.reason !== "refused") stepBackToHeld(wrapped, !turned.ok && turned.reason === "nothing")
    return turned
  }
  const wrapped: DoomDeck = {
    ...deck,
    push(writes, options) {
      const before = deck.view()
      const pushed = failed(() => deck.push(writes, options))
      if (!pushed.ok) {
        told(pushed.refused)
        return pushed
      }
      if ("unchanged" in pushed) return pushed
      const step = options?.step
      if (options?.follows === undefined && (step === undefined || step !== stepped)) stepOverHeld(wrapped)
      stepped = step
      if (shown !== null && (step === undefined || shown.step !== step)) hide()
      const [cut] = detachedBlocks(before, deck.view(), writes)
      if (cut !== undefined) {
        shown = { step }
        detach.show(blockName(before, cut), () => {
          hide()
          takeBack()
        })
      }
      return pushed
    },
    undo() {
      return cancelHeld(wrapped) ? { ok: false, reason: "nothing" } : takeBack()
    },
    redo() {
      stepped = undefined
      const turned = turnedOver(() => deck.redo(), refusalCopy.redoChanged)
      if (turned.ok) stepOverHeld(wrapped)
      return turned
    },
  }
  return wrapped
}
