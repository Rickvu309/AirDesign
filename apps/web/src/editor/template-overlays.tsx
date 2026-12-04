import { useState } from "react"
import type { GeneralAccess } from "@/copy/template-copy"
import { useDeckTemplate, useMakeTemplate } from "@/decks/deck-template"
import type { EditorStart } from "@/editor/editor-start"
import { TemplateModePill } from "@/editor/editor-chrome"
import { PostExportNotice } from "@/editor/post-export-notice"
import type { ExportFlow } from "@/export/export-flow"

export type TemplateMode = {
  readonly access: GeneralAccess | undefined
  readonly canMake: boolean
  readonly making: boolean
  readonly make: () => void
  readonly offer: (() => void) | undefined
  readonly postExport: boolean
}

export function useTemplateMode(
  deck: string,
  start: Pick<EditorStart, "templateAccess" | "canMakeTemplate" | "postExport">,
): TemplateMode {
  const template = useMakeTemplate()
  const canMake = start.templateAccess === undefined && start.canMakeTemplate !== false
  const make = () => void template.make(deck)
  return {
    access: start.templateAccess,
    canMake,
    making: template.making,
    make,
    offer: canMake ? make : undefined,
    postExport: start.postExport === true,
  }
}

export function useTemplateStart(deck: string | null, start: EditorStart, request: string | undefined): EditorStart {
  const asked = request === undefined ? start : { ...start, aira: { ...start.aira, request } }
  return { ...asked, ...useDeckTemplate(deck, start.templateAccess) }
}

export function TemplateOverlays({ mode, exporting }: { readonly mode: TemplateMode; readonly exporting: ExportFlow }) {
  const [shown, setShown] = useState(mode.postExport)
  if (mode.access !== undefined)
    return <TemplateModePill access={mode.access} onClick={() => exporting.control.openDialog()} />
  if (!mode.canMake || (!exporting.exported && !shown)) return null
  const { view, slides } = exporting.control.target
  return (
    <PostExportNotice
      view={view}
      slides={slides}
      making={mode.making}
      onMakeTemplate={mode.make}
      onDismiss={() => {
        setShown(false)
        exporting.dismissExported()
      }}
    />
  )
}
