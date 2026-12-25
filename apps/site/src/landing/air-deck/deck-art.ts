import type { ImageMetadata } from "astro"

const files = import.meta.glob<ImageMetadata>("./art/*.webp", { eager: true, import: "default" })

export function slidePicture(name: string): string {
  const file = files[`./art/${name}.webp`]
  if (file === undefined) throw new Error(`no slide picture is named ${name}`)
  return file.src
}

export const slidePictures = ["cover", "decisions", "flavours", "months", "money", "cities", "fruit", "ask"] as const

export const storesByYear = [
  { year: "FY22", share: 12 },
  { year: "FY23", share: 24 },
  { year: "FY24", share: 41 },
  { year: "FY25", share: 63 },
  { year: "FY26", share: 88 },
] as const
