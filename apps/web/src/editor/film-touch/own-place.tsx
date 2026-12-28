import * as doom from "@airdesign/doom"
import { Button } from "@/components/ui/button"
import { filmShapeCopy as words } from "@/copy/film-shape-copy"
import { useDoomSlice } from "@/lib/doom-slice"
import { type Changed, takenOut } from "./shape-change"
import type { Format } from "./use-hand"

function speaksOf(view: doom.Doom, ids: readonly doom.NodeId[], changed: Changed): boolean {
  const inside = new Set(ids.flatMap((id) => [id, ...doom.descendantsOf(view, id).map((node) => node.id)]))
  return ids.length > 0 && ids.every((id) => changed.has(id)) && [...changed.keys()].every((id) => inside.has(id))
}

export function OwnPlace({
  format: { client, shape, made, changed, lost, standing, inAll, asMade, bringBack, done },
  slide,
  ids,
  name,
  ask,
}: {
  readonly format: Format
  readonly slide: doom.NodeId
  readonly ids: readonly doom.NodeId[]
  readonly name: (id: doom.NodeId) => string
  readonly ask: ((text: string) => void) | null
}) {
  const stands = useDoomSlice(client, standing)
  if (!stands || changed === null) return null
  const mine = [...changed.keys()]
  const out = takenOut(changed)
  const here = out
    ? ids.length === 0 && [...changed.values()].some((place) => place.slide === slide)
    : speaksOf(client.view(), ids, changed)
  if (!here) return null
  const offer = (label: string, act: () => unknown, disabled = false) => (
    <Button
      type="button"
      variant="muted"
      size="panel-caption"
      disabled={disabled}
      onClick={({ detail }) => void (detail > 1 ? undefined : act())}
    >
      {label}
    </Button>
  )
  if (lost !== null)
    return (
      <>
        <span role="status" className="px-2">
          {words.lostIn[lost.why](lost.shape)}
        </span>
        {offer(
          words.fitThere,
          () => {
            done()
            ask?.(words.askPlace(mine.map(name), lost.into, lost.from))
          },
          ask === null,
        )}
      </>
    )
  return (
    <>
      <span className="px-2">{out ? words.goneIn(shape) : words.changedIn(shape)}</span>
      {offer(out ? words.goneInAll : words.changeInAll, inAll)}
      {out ? offer(words.bringBack, bringBack) : offer(words.sameAs(made), asMade)}
    </>
  )
}
