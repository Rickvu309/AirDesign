import * as doom from "@airdesign/doom"
import { Fragment, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from "react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { EditorMenuRule } from "@/components/ui/editor-menu"
import { editorCopy } from "@/copy/editor-copy"
import { hitChain } from "@/editing/hit-test"
import { intentWrites } from "./editor-intents"
import { toggleIntents } from "./toggle-intents"
import { layerMenuItems, type LayerMenuItem, type LayerMenuKind } from "./layer-menu-items"
import { picked, unitOf, type Selection } from "./selection"
import type { SlideGeometry } from "@/editing/slide-geometry"
import type { EditorClient } from "./use-deck"

export const layerMenuText: Readonly<Record<LayerMenuKind, { readonly label: string; readonly shortcut?: string }>> = {
  copy: { label: editorCopy.copyLayer, shortcut: editorCopy.copyKey },
  cut: { label: editorCopy.cutLayer, shortcut: editorCopy.cutKey },
  paste: { label: editorCopy.pasteLayer, shortcut: editorCopy.pasteKey },
  duplicate: { label: editorCopy.duplicateLayer, shortcut: editorCopy.duplicateKey },
  delete: { label: editorCopy.deleteLayer, shortcut: editorCopy.deleteKey },
  front: { label: editorCopy.bringToFront, shortcut: editorCopy.bringToFrontKey },
  forward: { label: editorCopy.bringForward, shortcut: editorCopy.bringForwardKey },
  backward: { label: editorCopy.sendBackward, shortcut: editorCopy.sendBackwardKey },
  back: { label: editorCopy.sendToBack, shortcut: editorCopy.sendToBackKey },
  group: { label: editorCopy.groupLayers, shortcut: editorCopy.groupKey },
  ungroup: { label: editorCopy.ungroupLayers, shortcut: editorCopy.ungroupKey },
  frame: { label: editorCopy.frameSelection, shortcut: editorCopy.frameKey },
  "flip-horizontal": { label: editorCopy.flipHorizontal, shortcut: editorCopy.flipHorizontalKey },
  "flip-vertical": { label: editorCopy.flipVertical, shortcut: editorCopy.flipVerticalKey },
  mask: { label: editorCopy.useAsMask },
  unmask: { label: editorCopy.removeMask },
  detach: { label: editorCopy.detachBlock },
  lock: { label: editorCopy.lockLayer, shortcut: editorCopy.lockKey },
  unlock: { label: editorCopy.unlockLayer, shortcut: editorCopy.lockKey },
  hide: { label: editorCopy.hideLayer, shortcut: editorCopy.hideKey },
  show: { label: editorCopy.showLayer, shortcut: editorCopy.hideKey },
}

function editingText(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("[contenteditable]") !== null
}

export function LayerMenu(props: {
  readonly children: ReactNode
  readonly view: doom.Doom
  readonly geometry: SlideGeometry
  readonly selection: Selection
  readonly onSelection: (next: Selection) => void
  readonly scale: number
  readonly client: EditorClient
  readonly slideBox: RefObject<HTMLDivElement | null>
  readonly canPaste?: () => boolean
  readonly onAction?: (item: LayerMenuItem, selection: Selection) => void
}) {
  const point = useRef({ x: 0, y: 0 })
  const anchor = useRef({
    getBoundingClientRect() {
      return new DOMRect(point.current.x, point.current.y, 0, 0)
    },
  })
  const applied = useRef(false)
  const openedSelection = useRef<Selection>(props.selection)
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<readonly LayerMenuItem[]>([])
  const { view, geometry, selection, onSelection, scale, client, slideBox, canPaste, onAction } = props

  function onContextMenu(event: ReactMouseEvent) {
    if (editingText(event.target)) return
    event.preventDefault()
    const box = slideBox.current?.getBoundingClientRect()
    const layoutWidth = slideBox.current?.offsetWidth ?? 0
    const painted = box !== undefined && box.width > 0 && layoutWidth > 0 ? box.width / layoutWidth : 1
    const visual = Math.abs(painted - 1) < 0.001 ? scale : scale * painted
    const at =
      box === undefined || visual === 0
        ? { x: 0, y: 0 }
        : { x: (event.clientX - box.left) / visual, y: (event.clientY - box.top) / visual }
    const chain = hitChain(geometry.roots, at, 4.5 / (visual || 1), (id) => doom.lockedIn(view, id))
    if (chain === null) {
      setOpen(false)
      return
    }
    const deep = event.metaKey || event.ctrlKey
    const unit = unitOf(chain, selection.inside, deep)
    const next = selection.ids.includes(unit.id) ? selection : picked(chain, selection, { shift: false, deep })
    const offered = layerMenuItems(view, next.ids, { canPaste: canPaste?.() === true })
    if (offered.length === 0) {
      setOpen(false)
      return
    }
    applied.current = false
    openedSelection.current = next
    point.current = { x: event.clientX, y: event.clientY }
    if (next !== selection) onSelection(next)
    setItems(offered)
    setOpen(true)
  }

  function apply(item: LayerMenuItem) {
    if (applied.current || item.disabled === true) return
    applied.current = true
    if (onAction !== undefined) onAction(item, openedSelection.current)
    else if (item.kind === "detach") client.push(item.layers.map((node) => ({ node, prop: "origin", value: null })))
    else if (item.kind === "mask" || item.kind === "unmask") {
      const made = intentWrites(view, toggleIntents(view, item.layers, "mask"))
      if (made !== null) client.push(made.writes)
    }
    setOpen(false)
  }

  return (
    <div className="absolute inset-0" onContextMenu={onContextMenu}>
      {props.children}
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuContent
          anchor={anchor.current}
          finalFocus={false}
          variant="editor"
          className="flex w-max min-w-52 flex-col"
          data-keeps-selection
          data-layer-menu
        >
          {items.map((item, index) => {
            const previous = items[index - 1]
            const entry = layerMenuText[item.kind]
            return (
              <Fragment key={item.kind}>
                {previous !== undefined && previous.group !== item.group ? <EditorMenuRule /> : null}
                <DropdownMenuItem
                  variant="editor"
                  disabled={item.disabled === true}
                  className="gap-5.5"
                  onPointerDown={(event) => {
                    if (event.button !== 0) return
                    apply(item)
                  }}
                  onClick={() => apply(item)}
                >
                  <span className="min-w-0 flex-1">{entry.label}</span>
                  {entry.shortcut === undefined ? null : (
                    <span aria-hidden="true" className="text-xs text-[var(--shortcut)]">
                      {entry.shortcut}
                    </span>
                  )}
                </DropdownMenuItem>
              </Fragment>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
