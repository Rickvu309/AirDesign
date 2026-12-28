import { ActionPill } from "@/components/ui/action-pill"
import { filmCopy } from "@/copy/film-copy"
import type { SwapNote } from "./screen-swap"

const words = filmCopy.screens
const mostShown = 2
const gap = 12

const labelOf = ({ act, nodes }: SwapNote) => (act === "back" ? words.back(nodes.length === 1) : words[act])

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
          key={[note.text, ...note.nodes].join()}
          text={note.opens ? `${words.swapped} ${note.text}` : note.text}
          action={labelOf(note)}
          onAct={() => onAnswer(note, true)}
          onClose={note.act === "read" ? undefined : () => onAnswer(note, false)}
        />
      ))}
    </div>
  )
}
