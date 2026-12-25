import type { Product } from "@airdesign/doom"
import { useEffect, useRef, useSyncExternalStore } from "react"
import type { AiraRemote } from "@/aira/aira-remote"
import { sizesCopy } from "@/copy/sizes-copy"
import { EverySizeBoard } from "@/sizes/every-size-board"
import { EverySizeButton } from "@/sizes/every-size-button"
import { EverySizePanel } from "@/sizes/every-size-panel"
import { useEverySize } from "@/sizes/use-every-size"
import { useDoomSlice } from "@/lib/doom-slice"
import { deckName, type EditorClient } from "./deck-session/index"
import type { EditorStart, useAiraTarget } from "./shell/index"
import { useLatestCallback } from "./slide-list/index"

export function useEditorSizes({
  client,
  id,
  product,
  size,
  start,
  viewOnly,
  aira,
  onAgent,
  onOpening,
  onShown,
}: {
  readonly client: EditorClient
  readonly id: string
  readonly product: Product
  readonly size: { readonly w: number; readonly h: number }
  readonly start: Pick<EditorStart, "sizes">
  readonly viewOnly: boolean
  readonly aira: Pick<ReturnType<typeof useAiraTarget>, "hasSlides" | "target">
  readonly onAgent: () => void
  readonly onOpening: () => void
  readonly onShown: () => void
}) {
  const title = useDoomSlice(client, deckName)
  const remote = useRef<AiraRemote>(null)
  const role = useSyncExternalStore(client.subscribe, client.role)
  const offered = product === "page" && role === "owner" && !viewOnly
  const sizes = useEverySize({ deck: id, size, remote, starts: offered && start.sizes === true, onAgent })
  const sizing = offered && sizes.open
  const button = useRef<HTMLButtonElement>(null)
  const open = (next: boolean) => {
    if (next) onOpening()
    sizes.onOpen(next)
  }
  const was = useRef(false)
  const onSizing = useLatestCallback(() => {
    if (was.current === sizing) return
    was.current = sizing
    if (sizing) onShown()
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) button.current?.focus({ preventScroll: true })
    })
  })
  useEffect(onSizing, [sizing, onSizing])
  const starter = { label: sizesCopy.starter, onPick: () => open(true) }
  return {
    sizing,
    close: () => {
      if (sizing) open(false)
    },
    aira: offered
      ? { remote, onNow: sizes.onNow, ...(aira.hasSlides && aira.target === undefined ? { starter } : {}) }
      : {},
    button: offered && aira.hasSlides ? <EverySizeButton ref={button} open={sizing} onOpen={open} /> : null,
    board: sizing ? <EverySizeBoard sizes={sizes} title={title} /> : null,
    panel: sizing ? <EverySizePanel sizes={sizes} /> : null,
  }
}
