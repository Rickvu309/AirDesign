import type { Product } from "@airdesign/doom"
import { shortcutCopy } from "./shortcut-copy.ts"

const { ArrowLeft, ArrowRight, Home, End, Escape, Enter } = shortcutCopy.keyNames

export const deckViewCopy = {
  openInAirDesign: "Open in AirDesign",
  outdated: "This view is out of date",
  resting: "Paused while a newer view is open",
  useThisView: "Use this one",
  opening: "Opening file",
  back: "Back to files",
  noDeck: "No file to show yet",
  counter: (at: number, count: number) => `${String(at)} / ${String(count)}`,
  fullscreen: "Fullscreen",
  look: "View",
  zoomLevel: (percent: number) => `${String(percent)}%`,
  editPhoto: (at: number, name?: string) => `Edit ${name ?? `photo ${String(at)}`}`,
  selectedLayer: "Selected layer",
  selectedLayerNamed: (name: string) => `Selected layer ${name}`,
  layersSelected: (count: number) => (count === 1 ? "1 layer" : `${String(count)} layers`),
  sharedWithChat: ", shared with the chat",
  clearSelection: "Clear selection",
  turnSideways: "Turn sideways to edit by hand",
  keys: {
    previous: ArrowLeft,
    next: ArrowRight,
    slide: [ArrowLeft, ArrowRight, Home, End].join(" "),
    clear: Escape,
    open: Enter,
  },
} as const

export const emptyDeckViewCopy = {
  deck: "No deck to show yet",
  page: "This file has no pages to show.",
  motion: "This film has no shots to show.",
} as const satisfies Readonly<Record<Product, string>>
