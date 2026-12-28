import type { CSSProperties } from "react"
import { cn } from "@/lib/class-names"

export function FirstPicture({
  address,
  className,
  style,
}: {
  readonly address: string
  readonly className?: string
  readonly style?: CSSProperties
}) {
  return (
    <img
      src={address}
      alt=""
      decoding="sync"
      draggable={false}
      data-film-first
      className={cn("pointer-events-none absolute", className)}
      style={style}
    />
  )
}
