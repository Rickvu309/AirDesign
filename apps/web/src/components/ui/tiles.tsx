import { cn } from "@/lib/class-names"
import "./tiles.css"

export function Tiles({ size, still = false }: { readonly size: 15 | 19 | 23 | 31; readonly still?: boolean }) {
  return (
    <span aria-hidden="true" data-tiles="" className={cn("tiles", still && "tiles-still")} style={{ fontSize: size }}>
      <i />
      <i />
      <i />
    </span>
  )
}
