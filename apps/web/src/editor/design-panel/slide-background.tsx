import { useId } from "react"
import { Button } from "@/components/ui/button"
import { designCopy } from "@/copy/design-copy"
import { UnionControl } from "@/design/controls/union"
import { resolveControl } from "@/design/panel-arrangement"
import { fillIcons } from "@/design/preset-icons"
import { ColorPicker } from "@/design/color-picker"
import type { Desc } from "@/design/control-desc"
import { ColorField, fieldLook } from "@/design/controls/color"
import { type DesignShown } from "@/design/design-shown"
import type { PanelPaint } from "@/design/panel"
import type { Palette } from "@/design/color-choices"
import { ControlView, DesignSection } from "./design-sections"

export function SlideBackground({
  shown,
  palette,
  onFill,
  onDraft,
  onCancelDraft,
  paint,
}: {
  shown: Pick<DesignShown, "background" | "fill" | "templateColors">
  palette: Palette
  onFill: (paint: PanelPaint, options?: { readonly step?: string }) => void
  onDraft?: ((paint: PanelPaint) => void) | undefined
  onCancelDraft?: (() => void) | undefined
  paint: Desc
}) {
  const { background } = shown
  const named = useId()
  const cases = paint.kind === "union" ? paint.cases : {}
  const base = resolveControl({
    trait: "fills",
    field: "paint",
    label: designCopy.background,
    desc: {
      kind: "union",
      plain: null,
      cases: {
        ...Object.fromEntries(Object.entries(cases).filter(([key]) => ["solid", "gradient", "image"].includes(key))),
      },
    },
    value: shown.fill ?? (background.value === undefined ? { image: null } : { solid: background.value }),
    mixed: false,
    inherited: false,
    reset: null,
  })
  const control = {
    ...base,
    look: {
      ...base.look,
      options: { solid: fillIcons.solid, gradient: fillIcons.gradient, image: fillIcons.image },
    },
  }
  return (
    <DesignSection title={designCopy.background}>
      <UnionControl
        control={control}
        palette={palette}
        onChange={(value, options) => onFill(value as PanelPaint, options)}
        onDraft={onDraft === undefined ? undefined : (value) => onDraft(value as PanelPaint)}
        onCancelDraft={onCancelDraft}
        inner={(props) =>
          props.control.field === "paint.solid" ? (
            <ColorPicker
              title={designCopy.background}
              value={background.value}
              palette={palette}
              onPick={(solid, options) => onFill({ solid }, options)}
              onDraft={onDraft === undefined ? undefined : (solid) => onDraft({ solid })}
              onCancelDraft={onCancelDraft}
              trigger={
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={designCopy.backgroundColor(background.name)}
                  data-design-swatch
                  className={fieldLook}
                />
              }
            >
              <ColorField id={named} css={background.css} name={background.name} />
            </ColorPicker>
          ) : (
            <ControlView {...props} />
          )
        }
      />
    </DesignSection>
  )
}
