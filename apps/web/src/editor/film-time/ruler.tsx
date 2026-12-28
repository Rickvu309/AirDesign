import { filmTimeCopy as words } from "@/copy/film-time-copy"
import { secondsApart } from "./seconds-apart"

export function Ruler({ seconds, secondWidth }: { readonly seconds: number; readonly secondWidth: number }) {
  const step = secondsApart(secondWidth)
  return (
    <div aria-hidden="true" className="relative h-6 touch-none">
      {Array.from({ length: Math.ceil(seconds / step) }, (_, index) => (
        <span
          key={index}
          className="absolute bottom-1 whitespace-nowrap border-l border-field-edge pl-1 text-[length:var(--type-badge)] leading-none text-muted-foreground tabular-nums"
          style={{ left: index * step * secondWidth }}
        >
          {words.mark(index * step)}
        </span>
      ))}
    </div>
  )
}
