import { StatusPill } from "@/components/ui/status-pill"

export function FilmDrop({ words }: { readonly words: string }) {
  return (
    <div
      data-film-drop
      className="pointer-events-none absolute inset-2 flex items-start justify-center rounded-xl pt-16 ring-2 ring-ring ring-inset"
    >
      <StatusPill layout="message">{words}</StatusPill>
    </div>
  )
}
