import type { FileFormat, FormatOf } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"
import { sizeWords, type SizeWords } from "@/copy/home-copy"

const shapes: Readonly<Record<FileFormat | "deck", { readonly w: number; readonly h: number }>> = {
  deck: { w: 13, h: 8.3 },
  wide: { w: 13.5, h: 7.6 },
  standard: { w: 12, h: 9 },
  tall: { w: 7.3, h: 13 },
  portrait: { w: 9.6, h: 12 },
  square: { w: 11, h: 11 },
  story: { w: 7.3, h: 13 },
  a4: { w: 9.2, h: 13 },
  poster: { w: 9.9, h: 14 },
}

export const sizeNote = "ml-auto pl-4 text-[length:var(--type-caption)] text-muted-foreground tabular-nums"

export function FileShape({ of }: { of: keyof typeof shapes }) {
  const { w, h } = shapes[of]
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x={(16 - w) / 2} y={(16 - h) / 2} width={w} height={h} rx="1.5" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  )
}

function Size({ format, words: { name, size } }: { format: FileFormat; words: SizeWords }) {
  return (
    <>
      <FileShape of={format} />
      {name}
      <span className={sizeNote}>{size}</span>
    </>
  )
}

export const PageSize = ({ format }: { format: FormatOf<"page"> }) => (
  <Size format={format} words={sizeWords.page[format]} />
)

export function FileSize({ product, format }: { product: Product; format: FileFormat }) {
  const words: Partial<Record<FileFormat, SizeWords>> = sizeWords[product]
  return words[format] === undefined ? null : <Size format={format} words={words[format]} />
}
