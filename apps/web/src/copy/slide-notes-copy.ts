import { forEachProduct } from "./product-words.ts"

const notesOf = (count: number) => (count === 1 ? "1 note" : `${String(count)} notes`)

export const slideNotesCopy = {
  words: "Note",
  ask: "What should change?",
  close: "Close note",
  remove: "Remove",
  sendAgain: "Send again",
  note: (number: number, name: string) => `Note ${String(number)}, ${name}`,
  sentNote: (name: string) => `Sent note, ${name}`,
  changedNote: (name: string) => `Changed, ${name}`,
  seeBefore: "Hold to see before",
  before: "Before",
  seeChanges: (count: number) => `See ${count === 1 ? "1 change" : `${String(count)} changes`}`,
  changed: (count: number) => `${notesOf(count)} changed`,
  layer: "Layer",
  layers: (count: number) => `${String(count)} layers`,
  send: (count: number) => `Send ${notesOf(count)}`,
  retry: (count: number) => `Send ${notesOf(count)} again`,
  more: (count: number) => `${String(count)} more`,
  refused: "The chat has not taken your notes",
  sent: "Notes are in the chat",
  quick: {
    text: ["Shorter", "Punchier", "Bigger"],
    other: ["Simpler", "Bigger", "Another color"],
  },
  told: forEachProduct(({ file, Unit }) => ({
    message: (name: string, id: string) => `Change these in my AirDesign ${file} "${name}" (${file} ${id}):`,
    line: (number: number, at: number, unitId: string, name: string, layers: string, words: string) =>
      `${String(number)}. ${Unit} ${String(at)} (${unitId}), ${name} (${layers}): ${words}`,
  })),
} as const
