import * as doom from "@airdesign/doom"
import { useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from "react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { editorCopy } from "@/copy/editor-copy"
import { hitChain } from "@/editing/hit-test"
import { intentWrites } from "./editor-intents"
import { toggleIntents } from "./toggle-intents"
import { layerMenuItems, type LayerMenuItem } from "./layer-menu-items"
import { picked, unitOf, type Selection } from "./selection"
import type { SlideGeometry } from "@/editing/slide-geometry"
import type { EditorClient } from "./use-deck"

const itemLabels: Readonly<Record<LayerMenuItem["kind"], string>> = {
  mask: editorCopy.useAsMask,
  unmask: editorCopy.removeMask,
  detach: editorCopy.detachBlock,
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
}) {
  const point = useRef({ x: 0, y: 0 })
  const anchor = useRef({
    getBoundingClientRect() {
      return new DOMRect(point.current.x, point.current.y, 0, 0)
    },
  })
  const applied = useRef(false)
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<readonly LayerMenuItem[]>([])
  const { view, geometry, selection, onSelection, scale, client, slideBox } = props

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
    const offered = layerMenuItems(view, next.ids)
    if (offered.length === 0) {
      setOpen(false)
      return
    }
    applied.current = false
    point.current = { x: event.clientX, y: event.clientY }
    if (next !== selection) onSelection(next)
    setItems(offered)
    setOpen(true)
  }

  function apply(item: LayerMenuItem) {
    if (applied.current) return
    applied.current = true
    if (item.kind === "detach") client.push(item.layers.map((node) => ({ node, prop: "origin", value: null })))
    else {
      const made = intentWrites(view, toggleIntents(view, item.layers, "mask"))
      if (made !== null) client.push(made.writes)
    }
    setOpen(false)
  }

  return (
    <div className="absolute inset-0" onContextMenu={onContextMenu}>
      {props.children}
      <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
        <DropdownMenuContent anchor={anchor.current} finalFocus={false} data-keeps-selection data-layer-menu>
          {items.map((item) => (
            <DropdownMenuItem
              key={item.kind}
              onPointerDown={(event) => {
                if (event.button !== 0) return
                apply(item)
              }}
              onClick={() => apply(item)}
            >
              {itemLabels[item.kind]}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
