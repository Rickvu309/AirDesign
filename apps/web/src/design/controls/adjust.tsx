import { resolveControl } from "@/design/panel-arrangement"
import { adjustOf } from "@airdesign/doom"
import { geometryCopy } from "@/copy/geometry-copy"
import { NumberField } from "@/design/controls/number"
import type { ControlProps } from "@/design/panel"

const percent = 1_000

function presetOf(parent: unknown): string | null {
  if (typeof parent !== "object" || parent === null || !("preset" in parent)) return null
  return typeof parent.preset === "string" ? parent.preset : null
}

export function AdjustControl({ control, palette, onChange, onDraft, onCancelDraft }: ControlProps) {
  const preset = presetOf(control.parent)
  const defaults = preset === null ? {} : adjustOf(preset)
  const names = Object.keys(defaults).filter(
    (name) => preset !== null && geometryCopy.adjust(preset, name) !== undefined,
  )
  const held =
    typeof control.value === "object" && control.value !== null
      ? (control.value as Readonly<Record<string, number>>)
      : {}
  if (control.desc.kind !== "named" || names.length === 0) return null
  const item = control.desc.item
  return (
    <div role="group" aria-label={control.label} data-control="adjust" className="grid grid-cols-1 gap-2">
      {names.map((name) => (
        <NumberField
          key={name}
          control={resolveControl({
            ...control,
            field: `${control.field}.${name}`,
            label: geometryCopy.adjust(preset ?? "", name) ?? name,
            desc: item,
            value: held[name] ?? defaults[name],
          })}
          palette={palette}
          onChange={(next, options) => onChange({ ...held, [name]: next }, options)}
          onDraft={onDraft === undefined ? undefined : (next) => onDraft({ ...held, [name]: next })}
          onCancelDraft={onCancelDraft}
          unit="%"
          kind="count"
          scale={percent}
        />
      ))}
    </div>
  )
}
