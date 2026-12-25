import { useState } from "react"

export type ShownPanel = "agent" | "design"

function stored(deck: string): string {
  return `airdesign.panel.${deck}`
}

export function keptPanel(deck: string): ShownPanel {
  try {
    return localStorage.getItem(stored(deck)) === "design" ? "design" : "agent"
  } catch {
    return "agent"
  }
}

export function keepPanel(deck: string, panel: ShownPanel): void {
  try {
    localStorage.setItem(stored(deck), panel)
  } catch {
    return
  }
}

export function useKeptPanel(deck: string, shown?: ShownPanel): [ShownPanel, (panel: ShownPanel) => void] {
  const [panel, setPanel] = useState(() => shown ?? keptPanel(deck))
  return [
    panel,
    (next) => {
      keepPanel(deck, next)
      setPanel(next)
    },
  ]
}

type PanelView = "slides" | "grid"

function storedOpen(view: PanelView): string {
  return `airdesign.panel-open.${view}`
}

export function keptOpen(view: PanelView, compact = false): boolean {
  if (compact) return false
  try {
    const kept = localStorage.getItem(storedOpen(view))
    return kept === null ? view === "slides" : kept === "open"
  } catch {
    return view === "slides"
  }
}

export function useKeptOpen(view: PanelView, compact: boolean): [boolean, (open: boolean, on?: PanelView) => void] {
  const [opens, setOpens] = useState(() => ({ slides: keptOpen("slides", compact), grid: keptOpen("grid", compact) }))
  return [
    opens[view],
    (open, on = view) => {
      try {
        localStorage.setItem(storedOpen(on), open ? "open" : "closed")
      } catch {
        void 0
      }
      setOpens((held) => ({ ...held, [on]: open }))
    },
  ]
}
