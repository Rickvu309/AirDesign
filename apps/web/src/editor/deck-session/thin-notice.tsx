import { designCopy, designFileCopy } from "@/copy/design-copy"
import { productCopy } from "@/copy/product-copy"
import { EditorToast } from "@/editor/deck-session/editor-toast"
import { pictureCopy } from "@/copy/picture-copy"
import { exportCopy, exportFileCopy } from "@/copy/export-copy"
import { refusalCopy, refusalFileCopy } from "@/copy/editor-copy"
import type { Product } from "@airdesign/doom"
import { useOpenProduct } from "@/lib/open-product"

type Shown = { readonly text: string; readonly action?: string }

const plainNotices = {
  "export-failed": { text: productCopy.exportFailed, action: exportCopy.tryAgain },
  "export-drawings": { text: exportCopy.drawingsMissing, action: exportCopy.tryAgain },
  "picture-type": { text: pictureCopy["picture-type"] },
  "picture-size": { text: pictureCopy["picture-size"] },
  "picture-unread": { text: pictureCopy["picture-unread"] },
  "picture-refused": { text: pictureCopy["picture-refused"] },
  "model-unread": { text: designCopy.modelUnread },
  "storage-failed": { text: productCopy.storageFailed },
  "set-aside": { text: productCopy.editsSetAside },
  "set-aside-one": { text: productCopy.editSetAside },
  "block-edits-dropped": { text: productCopy.blockEditsDropped, action: productCopy.dismiss },
  "text-refused": { text: productCopy.textRefused },
  "set-aside-too-large": { text: productCopy.editSetAsideTooLarge },
  "account-full": { text: refusalCopy.accountFull },
  newer: { text: productCopy.newerVersion, action: productCopy.reload },
} satisfies Record<string, Shown>

const fileNotices = (product: Product) =>
  ({
    "export-fonts": { text: exportFileCopy[product].fontsFailed, action: exportCopy.tryAgain },
    "export-capacity": { text: exportFileCopy[product].fontCapacity, action: exportFileCopy[product].chooseSlides },
    "model-refused": { text: designFileCopy[product].modelRefused },
    "model-simplified": { text: designFileCopy[product].modelSimplified },
    "deck-full": { text: refusalFileCopy[product].deckFull },
    "size-full": { text: refusalFileCopy[product].sizeFull },
  }) satisfies Record<string, Shown>

type PlainNotice = keyof typeof plainNotices

export type ThinNotice = PlainNotice | keyof ReturnType<typeof fileNotices>

type Acted = { readonly onTryAgain: (notice: ThinNotice) => void }

function Notice({ notice, shown, onTryAgain }: { readonly notice: ThinNotice; readonly shown: Shown } & Acted) {
  return (
    <EditorToast
      text={shown.text}
      {...(shown.action === undefined ? {} : { action: shown.action, onAct: () => onTryAgain(notice) })}
    />
  )
}

function FileNotice({ notice, onTryAgain }: { readonly notice: Exclude<ThinNotice, PlainNotice> } & Acted) {
  return <Notice notice={notice} shown={fileNotices(useOpenProduct())[notice]} onTryAgain={onTryAgain} />
}

const isPlain = (notice: ThinNotice): notice is PlainNotice => Object.hasOwn(plainNotices, notice)

export function ThinNoticeView({ notice, onTryAgain }: { readonly notice: ThinNotice | null } & Acted) {
  if (notice === null) return null
  return isPlain(notice) ? (
    <Notice notice={notice} shown={plainNotices[notice]} onTryAgain={onTryAgain} />
  ) : (
    <FileNotice notice={notice} onTryAgain={onTryAgain} />
  )
}
