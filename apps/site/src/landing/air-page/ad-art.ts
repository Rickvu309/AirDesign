import type { ImageMetadata } from "astro"

const files = import.meta.glob<ImageMetadata>("./art/*.webp", { eager: true, import: "default" })

export function adArt(name: string): string {
  const file = files[`./art/${name}.webp`]
  if (file === undefined) throw new Error(`no ad picture is named ${name}`)
  return file.src
}
