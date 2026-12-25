import type { FormatOf } from "@airdesign/catalog"
import { pageSizeWords } from "@/copy/home-copy"

const shapes: Readonly<Record<FormatOf<"page"> | "deck", { readonly w: number; readonly h: number }>> = {
  deck: { w: 13, h: 8.3 },
  portrait: { w: 9.6, h: 12 },
  square: { w: 11, h: 11 },
  story: { w: 7.3, h: 13 },
  a4: { w: 9.2, h: 13 },
  poster: { w: 9.9, h: 14 },
}

export function FileShape({ of }: { of: keyof typeof shapes }) {
  const { w, h } = shapes[of]
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x={(16 - w) / 2} y={(16 - h) / 2} width={w} height={h} rx="1.5" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  )
}

export function PageSize({ format }: { format: FormatOf<"page"> }) {
  const { name, size } = pageSizeWords[format]
  return (
    <>
      <FileShape of={format} />
      {name}
      <span className="ml-auto text-[length:var(--type-caption)] text-muted-foreground tabular-nums">{size}</span>
    </>
  )
}
