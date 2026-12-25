import type { ImageMetadata } from "astro"

const files = import.meta.glob<ImageMetadata>("./*.webp", { eager: true, import: "default" })

export function cutOut(name: string): string {
  const file = files[`./${name}.webp`]
  if (file === undefined) throw new Error(`no cut-out is named ${name}`)
  return file.src
}
