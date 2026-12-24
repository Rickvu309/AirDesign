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
} as const
