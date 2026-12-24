import { shortcutCopy } from "./shortcut-copy.ts"

const { ArrowLeft, ArrowRight, Home, End, Escape, Enter } = shortcutCopy.keyNames

export const deckViewCopy = {
  openInAirDesign: "Open in AirDesign",
  outdated: "This view is out of date",
  opening: "Opening deck",
  back: "Back to decks",
  noDeck: "No deck to show yet",
  slide: "Slide preview",
  previousSlide: "Previous slide",
  nextSlide: "Next slide",
  counter: (at: number, count: number) => `${String(at)} / ${String(count)}`,
  fullscreen: "Fullscreen",
  look: "View",
  zoomLevel: (percent: number) => `${String(percent)}%`,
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
