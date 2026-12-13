import { designCopy } from "@/copy/design-copy"
import { productCopy } from "@/copy/product-copy"
import { EditorToast } from "@/editor/deck-session/editor-toast"
import { pictureCopy } from "@/copy/picture-copy"
import { exportCopy } from "@/copy/export-copy"
import { refusalCopy } from "@/copy/editor-copy"

type Shown = { readonly text: string; readonly action?: string }

const notices = {
  "export-failed": { text: productCopy.exportFailed, action: exportCopy.tryAgain },
  "export-fonts": { text: designCopy.slidesFontFailed, action: exportCopy.tryAgain },
  "export-capacity": { text: exportCopy.fontCapacity, action: exportCopy.chooseSlides },
  "picture-type": { text: pictureCopy["picture-type"] },
  "picture-size": { text: pictureCopy["picture-size"] },
  "picture-unread": { text: pictureCopy["picture-unread"] },
  "picture-refused": { text: pictureCopy["picture-refused"] },
  "model-unread": { text: designCopy.modelUnread },
  "model-refused": { text: designCopy.modelRefused },
  "model-simplified": { text: designCopy.modelSimplified },
  "storage-failed": { text: productCopy.storageFailed },
  "set-aside": { text: productCopy.editsSetAside },
  "set-aside-one": { text: productCopy.editSetAside },
  "block-edits-dropped": { text: productCopy.blockEditsDropped, action: productCopy.dismiss },
  "text-refused": { text: productCopy.textRefused },
  "set-aside-too-large": { text: productCopy.editSetAsideTooLarge },
  "account-full": { text: refusalCopy.accountFull },
  "deck-full": { text: refusalCopy.deckFull },
  "size-full": { text: refusalCopy.sizeFull },
  newer: { text: productCopy.newerVersion, action: productCopy.reload },
} satisfies Record<string, Shown>

export type ThinNotice = keyof typeof notices

export function ThinNoticeView({
  notice,
  onTryAgain,
}: {
  notice: ThinNotice | null
  onTryAgain: (notice: ThinNotice) => void
}) {
  const shown: Shown | null = notice === null ? null : notices[notice]
  if (notice === null || shown === null) return null
  return (
    <EditorToast
      text={shown.text}
      {...(shown.action === undefined ? {} : { action: shown.action, onAct: () => onTryAgain(notice) })}
    />
  )
}
