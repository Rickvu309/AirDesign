import { fileWords } from "@airdesign/catalog/product-nouns"
import { forEachProduct } from "./product-words.ts"

const skippedSlides = fileWords.deck.unitsOf

export const slideSkipCopy = {
  skip: "Skip slide",
  unskip: "Unskip slide",
  skipSet: (count: number) => `Skip ${skippedSlides(count)}`,
  unskipSet: (count: number) => `Unskip ${skippedSlides(count)}`,
  skipped: "Skipped in Present",
  skippedInPresent: (count: number, number: number) =>
    count === 1 ? `Skipped slide ${String(number)} in Present` : `Skipped ${skippedSlides(count)} in Present`,
  shownInPresent: (count: number, number: number) =>
    count === 1 ? `Slide ${String(number)} shows in Present` : `${skippedSlides(count)} show in Present`,
} as const

export const slideListCopy = forEachProduct(({ file, unit, Unit, unitsOf }) => ({
  selectedName: (number: number, count: number) => `${Unit} ${String(number)} of ${String(count)}, selected`,
  selected: (count: number) => `${unitsOf(count)} selected`,
  nothingSelected: "Nothing selected",
  entered: (number: number) => `Editing ${unit} ${String(number)}. Tab moves through its layers`,
  newSlide: `New ${unit}`,
  chooseLayout: `Choose a layout for the new ${unit}`,
  addSlide: `Add ${unit}`,
  lastSlide: `A ${file} keeps at least one ${unit}.`,
  slideLimit: (limit: number) => `A ${file} can have up to ${unitsOf(limit)}.`,
  added: (number: number) => `Added ${unit} ${String(number)}`,
  duplicated: (number: number) => `Duplicated ${unit} ${String(number)}. The copy is ${unit} ${String(number + 1)}`,
  deletedSet: (count: number) => `${unitsOf(count)} deleted`,
  duplicatedSet: (count: number) => `Duplicated ${unitsOf(count)}`,
  deleted: (number: number) => `${Unit} ${String(number)} deleted`,
  moved: (from: number, to: number) => `Moved ${unit} ${String(from)} to position ${String(to)}`,
  movedSeveral: (count: number, to: number) => `Moved ${unitsOf(count)} to position ${String(to)}`,
  addAfterMenu: `Add ${unit} after`,
  addBelowMenu: `Add ${unit} in a new ${unit} group below`,
  moveBelowMenu: `Move to a new ${unit} group below`,
  addAfter: (number: number) => `Add ${unit} after ${unit} ${String(number)}`,
  addBelow: (group: number) => `Add ${unit} in a new ${unit} group below ${unit} group ${String(group)}`,
  moveGroup: (group: number) => `Move ${unit} group ${String(group)}`,
  groupMoved: (from: number, to: number) => `Moved ${unit} group ${String(from)} to position ${String(to)}`,
  setActions: (count: number) => ({
    clone: `Duplicate ${unitsOf(count)}`,
    remove: `Delete ${unitsOf(count)}`,
    up: `Move ${unitsOf(count)} up`,
    down: `Move ${unitsOf(count)} down`,
  }),
}))

export const slideMenuCopy = {
  open: "Open",
  openKey: "Enter",
  groupKeys: "Alt+ArrowUp Alt+ArrowDown",
  duplicate: "Duplicate",
  delete: "Delete",
  moveUp: "Move up",
  moveDown: "Move down",
  moveLeft: "Move left",
  moveRight: "Move right",
  duplicateKey: "Ctrl+D",
  deleteKey: "Backspace",
  moveUpKey: "Ctrl+[",
  moveDownKey: "Ctrl+]",
} as const
