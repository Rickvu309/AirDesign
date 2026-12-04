import { Globe, Link2, Lock, Plus } from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { templateCopy, type GeneralAccess } from "@/copy/template-copy"
import { tagLimits } from "@/export/share-limits"
import type { DeckRole, SharedPerson } from "@/export/share-state"
import { cn } from "@/lib/class-names"
import { composing } from "@/lib/composing"

export const deckRoleLabels: Readonly<Record<DeckRole, string>> = {
  "can-view": templateCopy.canViewRole,
  "can-edit": templateCopy.canEditRole,
}

const avatarTones: Readonly<Record<SharedPerson["role"], string>> = {
  owner: "bg-navy",
  "can-edit": "bg-primary-strong",
  "can-view": "bg-ink",
  "can-use": "bg-primary-strong",
  invited: "bg-quiet",
}

export function DeckRoleSelect({
  value,
  label,
  onRole,
  onRemove,
}: {
  readonly value: DeckRole
  readonly label: string
  readonly onRole: (role: DeckRole) => void
  readonly onRemove?: () => void
}) {
  return (
    <Select<DeckRole | "remove">
      value={value}
      onValueChange={(next) => {
        if (next === "remove") {
          onRemove?.()
          return
        }
        if (next === "can-view" || next === "can-edit") onRole(next)
      }}
    >
      <SelectTrigger aria-label={label} size="sm" variant="quiet">
        <SelectValue>
          {(selected: DeckRole | "remove" | null) =>
            selected === "can-edit" || selected === "can-view" ? deckRoleLabels[selected] : deckRoleLabels[value]
          }
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="end" alignItemWithTrigger={false} variant="menu" className="min-w-32">
        <SelectItem value="can-edit" variant="dense">
          {templateCopy.canEditRole}
        </SelectItem>
        <SelectItem value="can-view" variant="dense">
          {templateCopy.canViewRole}
        </SelectItem>
        {onRemove === undefined ? null : (
          <>
            <div className="my-1 h-px bg-line" role="separator" />
            <SelectItem value="remove" variant="danger">
              {templateCopy.removeAccess}
            </SelectItem>
          </>
        )}
      </SelectContent>
    </Select>
  )
}

export const templateAccessItems: readonly { readonly id: GeneralAccess; readonly icon: typeof Lock }[] = [
  { id: "restricted", icon: Lock },
  { id: "everyone", icon: Link2 },
  { id: "community", icon: Globe },
]

export const deckAccessItems: readonly { readonly id: "restricted" | "everyone"; readonly icon: typeof Lock }[] = [
  { id: "restricted", icon: Lock },
  { id: "everyone", icon: Link2 },
]

export function personName(person: SharedPerson): string {
  const name = person.name ?? person.email ?? ""
  return person.you === true ? templateCopy.you(name) : name
}

export function PersonAvatar({ person }: { readonly person: SharedPerson }) {
  const label = person.name ?? person.email ?? ""
  const initial = Array.from(label.trim())[0]?.toUpperCase() ?? "?"
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-7 shrink-0 items-center justify-center rounded-full text-[length:var(--type-caption)] font-semibold text-white",
        avatarTones[person.role],
      )}
    >
      {initial}
    </span>
  )
}

export function AccessChoices<Choice extends string>({
  items,
  chosen,
  labels,
  columns,
  disabled,
  onChoose,
}: {
  readonly items: readonly { readonly id: Choice; readonly icon: typeof Lock }[]
  readonly chosen: Choice
  readonly labels: Readonly<Record<Choice, string>>
  readonly columns: "grid-cols-2" | "grid-cols-3"
  readonly disabled: boolean
  readonly onChoose: (choice: Choice) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label={templateCopy.generalAccess}
      aria-disabled={disabled || undefined}
      className={cn("grid gap-1 rounded-[var(--shape-card)] bg-canvas p-1", columns)}
    >
      {items.map(({ id, icon: Icon }) => {
        const selected = chosen === id
        return (
          <Button
            key={id}
            variant="choice"
            size={columns === "grid-cols-2" ? "choice-wide" : "choice"}
            role="radio"
            aria-checked={selected}
            disabled={disabled && !selected}
            data-access-option={id}
            onClick={() => {
              if (!disabled) onChoose(id)
            }}
          >
            <Icon
              className={cn("size-3.5 shrink-0", selected ? "text-primary-strong" : "text-muted-foreground")}
              aria-hidden="true"
            />
            <span>{labels[id]}</span>
          </Button>
        )
      })}
    </div>
  )
}

export function TagChips({
  tags,
  onTags,
}: {
  readonly tags: readonly string[]
  readonly onTags: (tags: string[]) => void
}) {
  const [adding, setAdding] = useState<string | null>(null)
  const add = () => {
    const tag = (adding ?? "").trim()
    setAdding(null)
    if (tag !== "" && !tags.some((held) => held.toLowerCase() === tag.toLowerCase())) onTags([...tags, tag])
  }
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5">
      {tags.map((tag) => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 rounded-full bg-canvas ps-2.5 pe-1.5 py-0.5 text-[length:var(--type-caption)] leading-4 text-quiet"
        >
          {tag}
          <Button
            variant="tag-remove"
            size="tag-remove"
            aria-label={templateCopy.removeTag(tag)}
            onClick={() => onTags(tags.filter((item) => item !== tag))}
          >
            ×
          </Button>
        </span>
      ))}
      {adding !== null ? (
        <Input
          variant="tag"
          type="text"
          autoFocus
          aria-label={templateCopy.newTag}
          maxLength={tagLimits.length}
          value={adding}
          onChange={(event) => setAdding(event.currentTarget.value)}
          onBlur={add}
          onKeyDown={(event) => {
            if (composing(event)) return
            if (event.key === "Enter") {
              event.preventDefault()
              add()
            }
            if (event.key === "Escape") {
              event.preventDefault()
              event.stopPropagation()
              setAdding(null)
            }
          }}
          className="w-24"
        />
      ) : tags.length < tagLimits.count ? (
        <Button variant="muted" size="tag" onClick={() => setAdding("")}>
          <Plus className="size-3" aria-hidden="true" />
          <span>{templateCopy.addTag}</span>
        </Button>
      ) : null}
    </div>
  )
}
