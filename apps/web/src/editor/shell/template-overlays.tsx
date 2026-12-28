import type { Product } from "@airdesign/doom"
import { useState } from "react"
import { exportCopy } from "@/copy/export-copy"
import { templateCopy, type GeneralAccess } from "@/copy/template-copy"
import { useDeckTemplate, useMakeTemplate } from "@/decks/deck-template"
import type { EditorStart } from "./editor-start"
import { TemplateModePill, type PillLine } from "../slide-list/index"
import { PostExportNotice, type ExportNudge } from "./post-export-notice"
import type { ExportFlow } from "@/export/export-flow"
import { useViewWhile } from "@/lib/doom-slice"
import { useOpenProduct } from "@/lib/open-product"

export type TemplateMode = {
  readonly access: GeneralAccess | undefined
  readonly canMake: boolean
  readonly making: boolean
  readonly make: (keepImages?: boolean) => void
  readonly offer: (() => void) | undefined
  readonly fromShare: ((options: { readonly keepImages: boolean }) => void) | undefined
  readonly postExport: boolean
}

export function useTemplateMode(
  deck: string,
  start: Pick<EditorStart, "templateAccess" | "canMakeTemplate" | "postExport">,
): TemplateMode {
  const product = useOpenProduct()
  const template = useMakeTemplate()
  const canMake = start.templateAccess === undefined && start.canMakeTemplate !== false
  const make = (keepImages?: boolean) => void template.make(deck, product, keepImages)
  return {
    access: start.templateAccess,
    canMake,
    making: template.making,
    make,
    offer: canMake ? () => make() : undefined,
    fromShare: canMake ? ({ keepImages }) => make(keepImages) : undefined,
    postExport: start.postExport === true,
  }
}

export function useTemplateStart(deck: string | null, start: EditorStart, request: string | undefined): EditorStart {
  const asked = request === undefined ? start : { ...start, aira: { ...start.aira, request } }
  return { ...asked, ...useDeckTemplate(deck, start.templateAccess) }
}

export function templatePills(mode: TemplateMode, exporting: ExportFlow) {
  return (line: PillLine) =>
    mode.access === undefined ? null : (
      <TemplateModePill access={mode.access} line={line} onClick={() => exporting.control.openDialog()} />
    )
}

export function TemplateOverlays({ mode, exporting }: { readonly mode: TemplateMode; readonly exporting: ExportFlow }) {
  const [shown, setShown] = useState(mode.postExport)
  const product = useOpenProduct()
  const { slides } = exporting.control.target
  const exportAgain = {
    headline: exportCopy.againHeadline,
    action: exportCopy.again,
    busyAction: exportCopy.exporting,
    busy: exporting.control.printing !== null,
    onAct: exporting.exportAgain,
  }
  const nudge = {
    deck: {
      offered: mode.canMake,
      headline: templateCopy.exportedNudgeHeadline,
      action: templateCopy.makeTemplate,
      busyAction: templateCopy.makingTemplate,
      busy: mode.making,
      onAct: () => mode.make(),
    },
    page: { offered: true, ...exportAgain },
    motion: { offered: false, ...exportAgain },
  }[product] satisfies Readonly<Record<Product, ExportNudge & { readonly offered: boolean }>>[Product]
  const noticed = mode.access === undefined && nudge.offered && (exporting.exported || shown)
  const view = useViewWhile(exporting.control.target.live, noticed)
  if (!noticed) return null
  return (
    <PostExportNotice
      view={view}
      slides={slides}
      nudge={nudge}
      onDismiss={() => {
        setShown(false)
        exporting.dismissExported()
      }}
    />
  )
}
