import { toast } from "@/components/ui/toast"
import { ActionPill } from "@/components/ui/action-pill"
import { blockCopy, refusalFileCopy } from "@/copy/editor-copy"
import type { Product } from "@airdesign/doom"

const detachNotice = "block-detached"
const shownFor = 6000

export type DetachTell = {
  readonly show: (name: string, onUndo: () => void) => void
  readonly hide: () => void
  readonly unlinked?: (name: string, product: Product) => void
}

export const tellDetach: DetachTell = {
  show(name, onUndo) {
    toast.custom(
      () => (
        <div className="flex justify-center">
          <div className="pointer-events-auto w-max max-w-full shrink-0">
            <ActionPill text={blockCopy.detached(name)} action={blockCopy.undo} onAct={onUndo} />
          </div>
        </div>
      ),
      {
        id: detachNotice,
        duration: shownFor,
        unstyled: true,
        style: { left: 0, right: 0, pointerEvents: "none" },
      },
    )
  },
  hide() {
    toast.dismiss(detachNotice)
  },
  unlinked(name, product) {
    toast.custom(
      () => (
        <div className="flex justify-center">
          <div className="pointer-events-auto w-max max-w-full shrink-0">
            <ActionPill text={refusalFileCopy[product].unlinked(name)} />
          </div>
        </div>
      ),
      { id: detachNotice, duration: shownFor, unstyled: true, style: { left: 0, right: 0, pointerEvents: "none" } },
    )
  },
}
