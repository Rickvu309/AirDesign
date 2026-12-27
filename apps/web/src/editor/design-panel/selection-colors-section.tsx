import { Target } from "lucide-react"
import { useId } from "react"
import * as doom from "@airdesign/doom"
import { Button } from "@/components/ui/button"
import { selectionColorsCopy } from "@/copy/selection-colors-copy"
import type { Palette } from "@/design/color-choices"
import { ColorPicker } from "@/design/color-picker"
import { ColorField, fieldLook } from "@/design/controls/color"
import { colorRows, idsWithColor, replaceColorWrites } from "./design-selection-colors"
import { namedColorRows } from "./design-selection-names"
import { designShown } from "./design-shown"
import { DesignSection } from "./design-sections"
import type { Selection } from "../deck-session/index"
import type { EditorClient } from "../deck-session/index"

export function SelectionColors({
  client,
  view,
  slide,
  ids,
  palette,
  onSelection,
}: {
  readonly client: EditorClient
  readonly view: doom.Doom
  readonly slide: doom.NodeId
  readonly ids: readonly doom.NodeId[]
  readonly palette: Palette
  readonly onSelection: (selection: Selection) => void
}) {
  const id = useId()
  const theme = doom.deckOf(view).theme
  const scope = { slide, ids }
  const rows = namedColorRows(colorRows(view, theme, scope), palette.templateColors)
  const onSelect = (hex: string) => {
    const found = idsWithColor(view, theme, { slide, ids: [] }, hex)
    if (found.length > 0) onSelection({ ids: found, inside: null })
  }
  if (rows.length === 0) return null
  return (
    <DesignSection title={selectionColorsCopy.section}>
      <div className="flex flex-col gap-2" data-selection-colors>
        {rows.map(({ hex, color, name }) => (
          <div key={hex} className="grid grid-cols-[minmax(0,1fr)_max-content] items-center gap-1">
            <ColorPicker
              title={selectionColorsCopy.section}
              value={color}
              palette={palette}
              onPick={(picked, options) => {
                designShown(client).set([])
                client.push(
                  replaceColorWrites(view, theme, scope, hex, picked),
                  options?.step === undefined ? undefined : { step: options.step },
                )
              }}
              onDraft={(picked) => designShown(client).set(replaceColorWrites(view, theme, scope, hex, picked))}
              onCancelDraft={() => designShown(client).set([])}
              trigger={<Button type="button" variant="ghost" aria-labelledby={`${id}-${hex}`} className={fieldLook} />}
            >
              <ColorField id={`${id}-${hex}`} css={`#${hex}`} name={name} disclosure={false} />
            </ColorPicker>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-[var(--control-dense)] shrink-0"
              aria-label={selectionColorsCopy.select(name)}
              title={selectionColorsCopy.select(name)}
              onClick={() => onSelect(hex)}
            >
              <Target />
            </Button>
          </div>
        ))}
      </div>
    </DesignSection>
  )
}
