import { ActionPill } from "@/components/ui/action-pill"
import { filmCopy } from "@/copy/film-copy"
import { noteText, type SwapNote } from "./screen-swap"

const words = filmCopy.screens
const mostShown = 2
const gap = 12

const labelOf = ({ kind, parts }: SwapNote) =>
  kind === "out" ? words.back(parts.length === 1) : kind === "lost" ? words.read : words.look

export function SwapNotes({
  notes,
  below,
  onAnswer,
}: {
  readonly notes: readonly SwapNote[]
  readonly below: number
  readonly onAnswer: (note: SwapNote, act: boolean) => void
}) {
  return (
    <div
      role="status"
      style={{ bottom: below + gap }}
      className="pointer-events-none absolute inset-x-0 z-10 flex flex-col items-center gap-2 px-6"
    >
      {notes.slice(0, mostShown).map((note) => (
        <ActionPill
          key={note.id}
          text={noteText(note)}
          action={labelOf(note)}
          onAct={() => onAnswer(note, true)}
          onClose={note.kind === "lost" ? undefined : () => onAnswer(note, false)}
        />
      ))}
    </div>
  )
}
