import type { FormatOf } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"

const counted = new Intl.NumberFormat("en")

type FileWords = {
  readonly foundOf: (count: number) => string
  readonly noMatchTitleOf: (query: string) => string
}

export const fileWords: FileWords = {
  foundOf: (count) => (count === 1 ? "1 file found" : `${counted.format(count)} files found`),
  noMatchTitleOf: (query) => `No files match “${query}”`,
}

type ProductWords = FileWords & {
  readonly mark: string
  readonly filter: string
  readonly allInTrashTitle: string
  readonly allInTrashBody: string
}

export const productWords = {
  deck: {
    mark: "Deck",
    filter: "Decks",
    foundOf: (count) => (count === 1 ? "1 deck found" : `${counted.format(count)} decks found`),
    noMatchTitleOf: (query) => `No decks match “${query}”`,
    allInTrashTitle: "No decks here",
    allInTrashBody: "Your decks are in Trash.",
  },
  page: {
    mark: "Page",
    filter: "Pages",
    foundOf: (count) => (count === 1 ? "1 page found" : `${counted.format(count)} pages found`),
    noMatchTitleOf: (query) => `No pages match “${query}”`,
    allInTrashTitle: "No pages here",
    allInTrashBody: "Your pages are in Trash.",
  },
  motion: {
    mark: "Video",
    filter: "Videos",
    foundOf: (count) => (count === 1 ? "1 video found" : `${counted.format(count)} videos found`),
    noMatchTitleOf: (query) => `No videos match “${query}”`,
    allInTrashTitle: "No videos here",
    allInTrashBody: "Your videos are in Trash.",
  },
} as const satisfies Readonly<Record<Product, ProductWords>>

export const homeCopy = {
  deckFullTitle: "Unable to start a new file",
  deckFullBody:
    "This account keeps as many files as this server allows. Move files you no longer need to Trash, delete them for good, then try again.",
  making: "Making your file",
  serverFailedBody: "AirDesign ran into a problem. Try again in a minute.",
  files: "Files",
  allFiles: "All files",
  trashNote: "Files here are removed for good after 30 days.",
  filter: "Show",
  filterAll: "All",
  showAllFiles: "Show all files",
  makeFirstFile: "Make your first file",
  renameFailed: "Couldn’t rename file",
  headlineShow: { opening: "What do you", styled: "want", closing: "to", answer: "launch?", hand: "You" },
  newFile: "New",
  kinds: { deck: "Deck", page: "Page", motion: "Motion" },
  autoSize: "Auto",
  autoSizeNote: "Aira picks",
  makes: (name: string) => `What to make: ${name}`,
  pageOf: (size: string) => `${size} page`,
  chose: { deck: "Make this a deck.", page: "Make this a page." },
} as const

export type SizeWords = { readonly name: string; readonly size: string }

export const pageSizeWords = {
  portrait: { name: "Portrait", size: "1080 × 1350 px" },
  square: { name: "Square", size: "1080 × 1080 px" },
  story: { name: "Story", size: "1080 × 1920 px" },
  a4: { name: "A4", size: "210 × 297 mm" },
  poster: { name: "Poster", size: "297 × 420 mm" },
} as const satisfies Readonly<Record<FormatOf<"page">, SizeWords>>

export const sizeWords = {
  deck: { wide: { name: "Wide", size: "16:9" }, standard: { name: "Standard", size: "4:3" } },
  page: pageSizeWords,
  motion: {
    wide: { name: "Wide", size: "16:9" },
    tall: { name: "Upright", size: "9:16" },
    square: { name: "Square", size: "1:1" },
  },
} as const satisfies { readonly [P in Product]: Readonly<Record<FormatOf<P>, SizeWords>> }
