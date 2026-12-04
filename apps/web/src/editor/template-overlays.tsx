import { useState } from "react"
import type { GeneralAccess } from "@/copy/template-copy"
import { useMakeTemplate } from "@/decks/deck-template"
import { TemplateModePill } from "@/editor/editor-chrome"
import { PostExportNotice } from "@/editor/post-export-notice"
import type { ExportFlow } from "@/export/export-flow"

export type TemplateMode = {
  readonly access: GeneralAccess | undefined
  readonly canMake: boolean
  readonly making: boolean
  readonly make: () => void
}

export function useTemplateMode(
  deck: string,
  start: { readonly templateAccess?: GeneralAccess; readonly canMakeTemplate?: boolean },
): TemplateMode {
  const template = useMakeTemplate()
  return {
    access: start.templateAccess,
    canMake: start.templateAccess === undefined && start.canMakeTemplate !== false,
    making: template.making,
    make: () => void template.make(deck),
  }
}

export function TemplateOverlays({
  mode,
  exporting,
  postExport,
}: {
  readonly mode: TemplateMode
  readonly exporting: ExportFlow
  readonly postExport: boolean | undefined
}) {
  const [shown, setShown] = useState(postExport === true)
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
