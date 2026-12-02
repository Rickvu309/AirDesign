import { useId } from "react"
import { Button } from "@/components/ui/button"
import { ModuleRow } from "@/settings/module-row"

export type PreferenceChoice<Value extends string> = { readonly value: Value; readonly label: string }

export function PreferenceRow<Value extends string>({
  title,
  status,
  value,
  choices,
  onPick,
}: {
  title: string
  status?: string
  value: Value | undefined
  choices: readonly PreferenceChoice<Value>[]
  onPick: (value: Value) => void
}) {
  const titleId = useId()
  return (
    <ModuleRow
      title={title}
      titleId={titleId}
      status={status}
      action={
        <div
          role="group"
          data-segments
          aria-labelledby={titleId}
          className="flex h-8 w-30 items-center gap-0.5 rounded-[var(--shape-control)] bg-[var(--panel-track)] p-0.5 shadow-[inset_0_0_0_1px_var(--field-edge)]"
        >
          {choices.map((choice) => {
            const chosen = choice.value === value
            return (
              <Button
                key={choice.value}
                type="button"
                variant="panel-segment"
                size="segment"
                aria-pressed={chosen}
                disabled={value === undefined}
                onClick={() => {
                  if (!chosen) onPick(choice.value)
                }}
                className="min-w-0 flex-1"
              >
                {choice.label}
              </Button>
            )
          })}
        </div>
      }
    />
  )
}
