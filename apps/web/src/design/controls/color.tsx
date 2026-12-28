import { controlLabel } from "@/design/controls/control-label"
import * as doom from "@airdesign/doom"
import { useId } from "react"
import { Button } from "@/components/ui/button"
import { designCopy } from "@/copy/design-copy"
import { fillWords } from "@/copy/fill-copy"
import { shownHex, shownName } from "@/design/color-choices"
import { ColorPicker, lightCss } from "@/design/color-picker"
import type { ControlProps } from "@/design/panel"
import { EditorIcon } from "@/components/ui/editor-icons"
import { cn } from "@/lib/class-names"

export function ColorField({
  id,
  css,
  name,
  inherited = false,
  disclosure = true,
}: {
  id: string
  css: string | null
  name: string
  inherited?: boolean
  disclosure?: boolean
}) {
  return (
    <>
      <span
        className={cn(
          "size-3.5 shrink-0 rounded-[var(--shape-swatch)]",
          css === null || lightCss(css) ? "shadow-[0px_0px_0px_1px_var(--field-edge)]" : null,
        )}
        style={css === null ? undefined : { background: css }}
        aria-hidden
      />
      <span
        id={id}
        className={cn("truncate text-[length:var(--type-caption)]", inherited ? "text-quiet" : "text-foreground")}
      >
        {name}
      </span>
      {disclosure ? (
        <span data-color-disclosure className="ml-auto shrink-0 text-quiet">
          <EditorIcon name="chev" size={12} className="size-3" />
        </span>
      ) : null}
    </>
  )
}

export const fieldLook =
  "h-[var(--control-dense)] w-full min-w-0 justify-start gap-2 rounded-[var(--shape-control)] border-0 bg-white px-2 font-normal shadow-[inset_0px_0px_0px_1px_var(--field-edge)] hover:bg-white active:translate-y-0"

export function ColorControl({ control, palette, onChange, onDraft, onCancelDraft }: ControlProps) {
  const label = useId()
  const named = useId()
  const held = control.mixed ? undefined : doom.readColor(control.value)
  const css = held === undefined ? null : `#${shownHex(held, palette.templateColors)}`
  const removable = control.reset !== null
  const name = control.mixed
    ? designCopy.mixed
    : held === undefined
      ? removable
        ? fillWords.none
        : ""
      : shownName(held, palette.templateColors)
  return (
    <div
      role="group"
      aria-labelledby={label}
      className="flex flex-col gap-1"
      data-control="color"
      data-inherited={control.inherited ? "" : undefined}
    >
      {removable && control.look.name.show === "above" ? (
        <div className="flex min-h-6 items-center justify-between gap-2">
          <span id={label} className={controlLabel}>
            {control.label}
          </span>
          {held === undefined ? null : (
            <Button type="button" variant="ghost" size="panel-caption" onClick={() => onChange(null)}>
              {control.reset}
            </Button>
          )}
        </div>
      ) : (
        <span id={label} className={control.look.name.show === "hidden" ? "sr-only" : controlLabel}>
          {control.label}
        </span>
      )}
      <ColorPicker
        title={control.label}
        value={held}
        palette={palette}
        onPick={onChange}
        onDraft={onDraft}
        onCancelDraft={onCancelDraft}
        trigger={<Button type="button" variant="ghost" aria-labelledby={`${label} ${named}`} className={fieldLook} />}
      >
        <ColorField id={named} css={css} name={name} inherited={control.inherited} />
      </ColorPicker>
    </div>
  )
}
