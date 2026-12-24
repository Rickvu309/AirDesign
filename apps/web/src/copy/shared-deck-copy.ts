import { forEachProduct } from "./product-words.ts"

export const sharedDeckCopy = {
  home: "AirDesign home",
  signIn: "Sign in",
  counter: (at: number, count: number) => `${at} / ${count}`,
  closedTitle: "Sign in to open this file",
  tooLarge: (megabytes: number) =>
    `This file holds more than ${String(megabytes)} MB of layers, too much to show here.`,
  opening: "Opening shared file",
} as const

export const sharedFileCopy = forEachProduct(({ file, units }) => ({
  sharedBy: (owner: string) => `${owner} shared this ${file}.`,
  sharedToEdit: (owner: string | null) =>
    owner === null ? `Sign in to edit this ${file}.` : `${owner} shared this ${file}. Sign in to edit it.`,
  empty: `This ${file} has no ${units} to show.`,
}))
