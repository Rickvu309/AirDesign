import { productDefaults } from "@airdesign/catalog"
import { IconPreview } from "@airdesign/render"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { FileDown, Image, Layers, MessageSquare, Presentation, Search } from "lucide-react"
import { useEffect, useId, useRef, useState, type ComponentType, type KeyboardEvent } from "react"
import { editorCopy, editorFileCopy } from "@/copy/editor-copy"
import { feedbackCopy } from "@/copy/feedback-copy"
import { cn } from "@/lib/class-names"
import { composing } from "@/lib/composing"
import { stepHighlight, type HighlightKey } from "./actions-highlight"
import { iconResults, packTabs, useIconSearch, type PackTab } from "./icon-results"
import { useLogoSearch, type FoundLogo, type LogoSearch } from "./logo-search"
import { pickPicture } from "../design-panel/index"
import type { ActionRun, StoredLogo } from "../canvas-gestures/index"
import { useOpenProduct } from "@/lib/open-product"
import type { Product } from "@airdesign/doom"

export const idleRun: ActionRun = {
  icon: () => undefined,
  picture: () => undefined,
  exportAs: () => undefined,
  stored: () => [],
  reuse: () => undefined,
}

type Action = {
  readonly key: string
  readonly label: string
  readonly shortcut?: string | undefined
  readonly glyph: ComponentType<{ className?: string }>
  readonly run: (run: ActionRun, finish: () => void) => void
}

type Group = {
  readonly id: string
  readonly title: (product: Product) => string
  readonly find: (words: string, product: Product, run: ActionRun) => readonly Action[]
}

const imageGroup: Group = {
  id: "image",
  title: () => editorCopy.imageGroup,
  find: (words) =>
    words === "" || `${editorCopy.imageGroup} ${editorCopy.placeImage} picture`.toLowerCase().includes(words)
      ? [
          {
            key: "place-image",
            label: editorCopy.placeImage,
            glyph: Image,
            run(run, finish) {
              pickPicture((file) => run.picture(file))
              finish()
            },
          },
        ]
      : [],
}

const exports = [
  { key: "export-pdf", format: "pdf", label: editorCopy.exportPdf, words: "pdf print", glyph: FileDown },
  {
    key: "export-pptx",
    format: "pptx",
    label: editorCopy.exportPowerPoint,
    words: "powerpoint pptx",
    glyph: Presentation,
  },
] as const

const deckGroup: Group = {
  id: "deck",
  title: (product) => editorFileCopy[product].fileGroup,
  find: (words, product) =>
    exports
      .filter(
        (each) =>
          productDefaults[product].outputs.includes(each.format) &&
          (words === "" ||
            `${editorFileCopy[product].fileGroup} ${each.label} ${each.words}`.toLowerCase().includes(words)),
      )
      .map(({ key, format, label, glyph }) => ({
        key,
        label,
        glyph,
        run(run, finish) {
          finish()
          run.exportAs(format)
        },
      })),
}

const layerGroup: Group = {
  id: "layer",
  title: () => editorCopy.layerGroup,
  find: (words, _product, run) =>
    (run.layers?.() ?? [])
      .filter(
        (each) => words === "" || `${editorCopy.layerGroup} ${each.label} ${each.words}`.toLowerCase().includes(words),
      )
      .map((each) => ({
        key: each.key,
        label: each.label,
        shortcut: each.shortcut,
        glyph: Layers,
        run(_run, finish) {
          finish()
          each.run()
        },
      })),
}

const actionGroups: readonly Group[] = [imageGroup, deckGroup, layerGroup]
const iconColumns = 8
const highlightKeys = new Set<string>(["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"])

const highlightKey = (key: string): key is HighlightKey => highlightKeys.has(key)

const optionClass = "cursor-default rounded-md aria-selected:bg-muted"
const rowClass = cn(optionClass, "flex h-8 w-full items-center gap-2.5 px-2 text-left text-[length:var(--type-dense)]")

const logoLine: Partial<Record<LogoSearch["state"], string>> = {
  none: editorCopy.noLogo,
  small: editorCopy.smallLogo,
  offline: editorCopy.logosOffline,
  limit: editorCopy.logosLimit,
}

const foundLogos = (search: LogoSearch): readonly FoundLogo[] => (search.state === "found" ? search.logos : [])

const shownStored = 4

function storedLogos(run: ActionRun, words: string): readonly StoredLogo[] {
  const wanted = words.toLowerCase()
  if (wanted.length < 2) return []
  return run
    .stored()
    .filter((logo) => {
      const name = logo.name.toLowerCase()
      return name !== "" && (name.includes(wanted) || wanted.includes(name))
    })
    .slice(0, shownStored)
}

type LogoRow = {
  readonly key: string
  readonly from: string
  readonly name: string
  readonly url: string | undefined
  readonly kind: string
}

export function ActionsPanel(props: {
  readonly run: ActionRun
  readonly finish: () => void
  readonly onFeedback: () => void
}) {
  const product = useOpenProduct()
  const id = useId()
  const field = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState("")
  const [all, setAll] = useState(false)
  const [active, setActive] = useState<string | number | null>(null)
  const [tab, setTab] = useState<PackTab>("all")
  const search = useIconSearch()
  const words = query.trim()
  const icons = iconResults(search, words, tab, all)
  const sections = all
    ? []
    : actionGroups
        .map((group) => ({ group, actions: group.find(words.toLowerCase(), product, props.run) }))
        .filter((each) => each.actions.length > 0)
  const feedback = !all && feedbackCopy.title.toLowerCase().includes(words.toLowerCase())
  const logoSearch = useLogoSearch(all ? "" : words)
  const stored = all || logoSearch.state === "waiting" ? [] : storedLogos(props.run, words)
  const found = foundLogos(logoSearch)
  const logos: readonly LogoRow[] = [
    ...stored.map((logo) => ({
      key: `stored-${logo.asset}`,
      from: "stored",
      name: logo.name,
      url: logo.url,
      kind: editorFileCopy[product].inFile,
    })),
    ...found.map((logo) => ({
      key: `logo-${logo.id}`,
      from: logo.from,
      name: logo.name,
      url: logo.url,
      kind: editorCopy.logoKinds[logo.kind],
    })),
  ]
  const actionRows = sections.flatMap((each) => each.actions)
  const rows = [
    ...actionRows,
    ...stored.map((logo): Action => ({
      key: `stored-${logo.asset}`,
      label: logo.name,
      glyph: Image,
      run(run, finish) {
        run.reuse(logo.asset, logo.name)
        finish()
      },
    })),
    ...found.map((logo): Action => ({
      key: `logo-${logo.id}`,
      label: logo.name,
      glyph: Image,
      run(run, finish) {
        run.picture(logo.file, logo.name)
        finish()
      },
    })),
  ]
  const actionCount = rows.length + Number(feedback)
  const layout = { rows: actionCount, icons: icons.length, columns: iconColumns }
  const total = layout.rows + layout.icons
  const keys = [
    ...rows.map((row) => row.key),
    ...(feedback ? ["feedback"] : []),
    ...icons.map((icon) => `icon-${icon.name}`),
  ]
  const pinned = typeof active === "number" ? keys[active] : undefined
  if (pinned !== undefined) setActive(pinned)
  const at = typeof active === "string" ? keys.indexOf(active) : (active ?? -1)
  const highlighted = at >= 0 && at < total ? at : null
  const optionId = (index: number) => `${id}-option-${index}`
  const listId = `${id}-results`
  const iconListId = `${id}-icon-results`

  const highlightedId = highlighted === null ? null : optionId(highlighted)
  useEffect(() => {
    if (highlightedId === null) return
    window.document.getElementById(highlightedId)?.scrollIntoView?.({ block: "nearest" })
  }, [highlightedId])

  const choose = (index: number) => {
    const row = rows[index]
    if (row !== undefined) {
      row.run(props.run, props.finish)
      return
    }
    if (feedback && index === rows.length) {
      props.finish()
      props.onFeedback()
      return
    }
    const icon = icons[index - actionCount]
    if (icon === undefined) return
    props.run.icon(icon.name)
    props.finish()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (composing(event)) return
    if (highlightKey(event.key)) {
      const next = stepHighlight(layout, highlighted, event.key)
      if (next === null) return
      event.preventDefault()
      setActive(keys[next] ?? null)
    } else if (event.key === "Enter" && highlighted !== null) {
      event.preventDefault()
      choose(highlighted)
    }
  }

  const option = (index: number) => ({
    id: optionId(index),
    role: "option",
    "aria-selected": index === highlighted,
    onMouseMove: () => {
      if (index !== highlighted) setActive(keys[index] ?? null)
    },
    onClick: () => choose(index),
  })

  const pick = (next: PackTab) => {
    setTab(next)
    setActive(words === "" ? null : actionCount)
  }

  const line = all || total > 0 ? undefined : logoLine[logoSearch.state]
  const nothing = total === 0 && line === undefined && (search !== undefined || words === "")
  return (
    <div className="flex flex-col gap-1 text-[length:var(--type-dense)]" data-actions-panel="">
      <label htmlFor={id} className="sr-only">
        {editorCopy.actionsSearch}
      </label>
      <div data-focus-ring className="relative flex items-center gap-2 rounded-lg bg-muted px-2.5">
        <Search className="size-3.5 shrink-0 text-quiet" />
        <Input
          variant="embedded"
          ref={field}
          id={id}
          type="search"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={!nothing}
          aria-controls={highlighted !== null && highlighted >= actionCount ? iconListId : listId}
          {...(highlighted === null ? {} : { "aria-activedescendant": optionId(highlighted) })}
          autoFocus
          placeholder={editorCopy.actionsSearch}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setActive(event.target.value.trim() === "" ? null : 0)
          }}
          onKeyDown={onKeyDown}
          className="h-8 w-full"
        />
        <span data-field-ring aria-hidden />
      </div>
      <div
        id={listId}
        role="listbox"
        aria-label={editorCopy.actions}
        className="flex flex-col gap-1"
        onMouseDown={(event) => event.preventDefault()}
      >
        {sections.map(({ group, actions }) => (
          <div key={group.id} role="group" aria-labelledby={`${id}-${group.id}`} data-actions-group={group.id}>
            <p id={`${id}-${group.id}`} className="px-2 pt-2 pb-1 text-[length:var(--type-dense)] text-quiet">
              {group.title(product)}
            </p>
            {actions.map((action) => (
              <div key={action.key} className={rowClass} {...option(rows.indexOf(action))}>
                <action.glyph className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{action.label}</span>
                {action.shortcut === undefined ? null : (
                  <span aria-hidden="true" className="shrink-0 text-xs text-quiet">
                    {action.shortcut}
                  </span>
                )}
              </div>
            ))}
          </div>
        ))}
        {logos.length === 0 && line === undefined ? null : (
          <div role="group" aria-labelledby={`${id}-logos`} data-actions-group="logos">
            <p id={`${id}-logos`} className="px-2 pt-2 pb-1 text-[length:var(--type-dense)] text-quiet">
              {editorCopy.logosGroup}
            </p>
            {logos.map((logo, index) => (
              <div
                key={logo.key}
                data-logo-option={logo.from}
                className={cn(rowClass, "h-10")}
                {...option(actionRows.length + index)}
              >
                <span className="flex h-6 w-12 shrink-0 items-center justify-center">
                  {logo.url === undefined ? null : (
                    <img src={logo.url} alt="" className="max-h-6 max-w-12 object-contain" draggable={false} />
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate">{logo.name}</span>
                <span className="shrink-0 text-quiet">{logo.kind}</span>
              </div>
            ))}
            {line === undefined ? null : (
              <p role="status" data-logo-line="" className="px-2 py-1 text-quiet">
                {line}
              </p>
            )}
          </div>
        )}
        {feedback && (
          <div data-feedback-action className={rowClass} {...option(rows.length)}>
            <MessageSquare className="size-4" aria-hidden="true" />
            {feedbackCopy.title}
          </div>
        )}
      </div>
      <div
        role="group"
        aria-labelledby={`${id}-icons`}
        data-actions-group="icons"
        onMouseDown={(event) => event.preventDefault()}
      >
        <p id={`${id}-icons`} className="px-2 pt-2 pb-1 text-quiet">
          {editorCopy.iconsGroup}
        </p>
        <div
          role="group"
          aria-label={editorCopy.iconPacks}
          className="mx-1 mb-1 flex h-7 items-center gap-0.5 rounded-[var(--shape-control)] bg-[var(--panel-track)] p-0.5"
        >
          {packTabs.map((each) => (
            <Button
              key={each}
              type="button"
              variant="panel-segment"
              size={null}
              aria-pressed={each === tab}
              onClick={() => pick(each)}
              className="min-w-0 flex-1"
            >
              <span className="px-1">{editorCopy.packTabs[each]}</span>
            </Button>
          ))}
        </div>
        <div id={iconListId} role="listbox" aria-labelledby={`${id}-icons`}>
          {icons.length === 0 ? null : (
            <div
              data-icon-grid
              className="grid gap-0.5 px-1"
              style={{ gridTemplateColumns: `repeat(${String(iconColumns)}, 1fr)` }}
            >
              {icons.map((icon, index) => (
                <div
                  key={icon.name}
                  data-icon={icon.name.includes("/") ? icon.name : `lucide/${icon.name}`}
                  aria-label={icon.label}
                  title={icon.label}
                  className={cn(optionClass, "flex size-8 items-center justify-center")}
                  {...option(actionCount + index)}
                >
                  <IconPreview name={icon.name} size={18} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {all || tab !== "all" ? null : (
        <button
          type="button"
          className={cn(rowClass, "-mt-1 text-quiet hover:bg-muted")}
          onClick={() => {
            setAll(true)
            setActive(null)
            field.current?.focus()
          }}
        >
          {editorCopy.allIcons}
        </button>
      )}
      <p role="status" className={nothing ? "px-2 py-1 text-quiet" : "sr-only"}>
        {nothing ? editorCopy.noActions : null}
      </p>
    </div>
  )
}
