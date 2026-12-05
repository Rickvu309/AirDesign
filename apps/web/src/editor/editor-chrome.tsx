import { Globe, LayoutTemplate, Link2, Lock } from "lucide-react"
import type { ReactNode } from "react"
import { AirdesignMark } from "@/components/ui/airdesign-mark"
import { DeckTitleEdit } from "@/editor/deck-title-edit"
import { LiveSaveStatus } from "@/editor/save-status"
import type { SaveSource } from "@/editing/save-shown"
import { EditorIcon } from "@/components/ui/editor-icons"
import { productCopy } from "@/copy/product-copy"
import { templateCopy, type GeneralAccess } from "@/copy/template-copy"
import { cn } from "@/lib/class-names"
import { surfaceShadow } from "@/components/ui/shadows"
import { Button } from "@/components/ui/button"
import { slideListCopy } from "@/copy/slide-list-copy"

export function DeckTitle({
  title,
  className,
  fieldClassName,
  onRename,
  onMakeTemplate,
  onTrash,
}: {
  title: string
  className?: string
  fieldClassName?: string
  onMakeTemplate?: () => void
  onTrash?: () => void
  onRename?: (name: string) => void
}) {
  if (onRename !== undefined)
    return (
      <DeckTitleEdit
        title={title}
        onRename={onRename}
        {...(onMakeTemplate === undefined ? {} : { onMakeTemplate })}
        {...(onTrash === undefined ? {} : { onTrash })}
        {...(className === undefined ? {} : { className })}
        {...(fieldClassName === undefined ? {} : { fieldClassName })}
      />
    )
  return (
    <span className={cn("flex min-w-0 items-center gap-1", className)}>
      <span className="min-w-0 truncate text-[length:var(--type-dense)] font-medium text-foreground">{title}</span>
      <EditorIcon name="chev" size={14} tone="faint" />
    </span>
  )
}

export function PanelHead({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-14 shrink-0 items-center justify-between border-b border-line pr-2 pl-3">{children}</div>
  )
}

export function Island({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex h-11 items-center gap-1 rounded-xl bg-white px-1.5", surfaceShadow, className)}>
      {children}
    </div>
  )
}

export type GridHeadProps = {
  title: string
  save: SaveSource | null
  canAdd: boolean
  onAdd: () => void
  onSlides: () => void
  onTrash?: () => void
  onRename?: (name: string) => void
  selected?: number | null
}

export function GridHead({ title, save, canAdd, onAdd, onSlides, onRename, onTrash, selected = null }: GridHeadProps) {
  return (
    <Island>
      <a
        href="/"
        aria-label={productCopy.goToDecks}
        className="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-black/4"
      >
        <AirdesignMark size={20} />
      </a>
      <DeckTitle
        title={title}
        className="max-w-60 pr-2 pl-0.5"
        {...(onRename === undefined ? {} : { onRename })}
        {...(onTrash === undefined ? {} : { onTrash })}
      />
      {save === null ? null : <LiveSaveStatus source={save} />}
      <Button
        type="button"
        variant="ghost"
        className={cn(
          "h-7 gap-1 rounded-md bg-white pr-2 pl-1.5 text-xs font-medium text-foreground hover:bg-white active:translate-y-0",
          surfaceShadow,
        )}
        disabled={!canAdd}
        onClick={onAdd}
      >
        <EditorIcon name="plus" size={13} />
        {slideListCopy.newSlide}
      </Button>
      <span aria-hidden="true" className="mx-1 block h-5 w-px bg-[var(--field-edge)]" />
      <Button
        type="button"
        variant="view-switch"
        size="icon"
        aria-label={slideListCopy.slidesView}
        aria-pressed={false}
        onClick={onSlides}
      >
        <EditorIcon name="slide" size={16} />
      </Button>
      <Button
        type="button"
        variant="view-switch"
        size="icon"
        aria-label={slideListCopy.gridView}
        aria-pressed
        onClick={onSlides}
      >
        <EditorIcon name="grid" size={16} />
      </Button>
      {selected === null ? null : (
        <span className="px-2 text-xs font-medium text-foreground tabular-nums" data-grid-selected>
          {slideListCopy.selected(selected)}
        </span>
      )}
    </Island>
  )
}

export function SidebarHead({
  title,
  onRename,
  onMakeTemplate,
  onTrash,
  homeHref,
  save = null,
  onGrid,
}: {
  title: string
  onMakeTemplate?: () => void
  onTrash?: () => void
  onRename?: (name: string) => void
  homeHref?: string
  save?: SaveSource | null
  onGrid?: () => void
}) {
  return (
    <div className="flex shrink-0 flex-col pt-2 pr-2 pb-1 pl-3 max-xl:pr-1.5 max-xl:pl-2">
      <div className="relative flex h-8 items-center gap-1 max-xl:gap-0">
        {homeHref === undefined ? (
          <AirdesignMark size={20} />
        ) : (
          <a
            href={homeHref}
            aria-label={productCopy.goToDecks}
            className="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-black/4 max-xl:w-5"
          >
            <AirdesignMark size={20} />
          </a>
        )}
        <DeckTitle
          title={title}
          className="min-w-0 flex-1"
          fieldClassName="max-xl:absolute max-xl:inset-y-0 max-xl:left-0 max-xl:z-30 max-xl:w-[calc(100vw-1rem)] max-xl:max-w-xl max-xl:items-center"
          {...(onRename === undefined ? {} : { onRename })}
          {...(onMakeTemplate === undefined ? {} : { onMakeTemplate })}
          {...(onTrash === undefined ? {} : { onTrash })}
        />
        {onGrid === undefined ? null : (
          <Button
            type="button"
            variant="view-switch"
            size="icon"
            aria-label={slideListCopy.gridView}
            aria-pressed={false}
            data-view-toggle
            className="max-xl:w-6"
            onClick={onGrid}
          >
            <EditorIcon name="grid" size={16} />
          </Button>
        )}
      </div>
      {save === null ? null : <LiveSaveStatus source={save} />}
    </div>
  )
}

export function TemplateModePill({
  access,
  onClick,
}: {
  readonly access: GeneralAccess
  readonly onClick: () => void
}) {
  const AccessIcon = access === "community" ? Globe : access === "everyone" ? Link2 : Lock
  return (
    <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center">
      <Button type="button" variant="template-pill" size="template-pill" data-template-badge={access} onClick={onClick}>
        <span className="inline-flex items-center gap-1.5 font-medium">
          <LayoutTemplate className="size-3.5 text-primary-strong" aria-hidden="true" />
          <span>{templateCopy.templateWord}</span>
        </span>
        <span aria-hidden="true" className="h-3.5 w-px bg-line" />
        <span className="inline-flex items-center gap-1 text-[length:var(--type-caption)] text-muted-foreground">
          <AccessIcon className="size-3" aria-hidden="true" />
          <span>{templateCopy.templateStatus[access]}</span>
        </span>
      </Button>
    </div>
  )
}
