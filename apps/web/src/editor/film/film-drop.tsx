import { StatusPill } from "@/components/ui/status-pill"
import { cn } from "@/lib/class-names"

export function FilmDrop({ words, aimed }: { readonly words: string; readonly aimed: boolean }) {
  return (
    <div
      data-film-drop
      className={cn(
        "pointer-events-none absolute inset-2 flex items-start justify-center rounded-xl pt-16",
        !aimed && "ring-2 ring-ring ring-inset",
      )}
    >
      <StatusPill layout="message">{words}</StatusPill>
    </div>
  )
}
