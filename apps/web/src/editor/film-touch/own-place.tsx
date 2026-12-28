import * as doom from "@airdesign/doom"
import { useCallback } from "react"
import { Button } from "@/components/ui/button"
import { filmShapeCopy as words } from "@/copy/film-shape-copy"
import { useDoomSlice } from "@/lib/doom-slice"
import { ownsPlace, placeAgain } from "../film-shape/index"
import type { Format } from "./use-hand"

const alone = (view: doom.Doom, id: doom.NodeId) => doom.isLive(view.nodes.get(id))

export function OwnPlace({
  format,
  slide,
  ids,
}: {
  readonly format: Format
  readonly slide: doom.NodeId
  readonly ids: readonly doom.NodeId[]
}) {
  const { client, shape, made, changed, standing, inAll } = format
  const mine =
    ids.length === 0
      ? [...(changed ?? [])].flatMap(([id, { slide: on, out }]) => (out !== null && on === slide ? [id] : []))
      : ids
  const key = mine.join(" ")
  const things = useCallback(
    (view: doom.Doom) => key.split(" ").flatMap((id) => (alone(view, id as doom.NodeId) ? [id as doom.NodeId] : [])),
    [key],
  )
  const owns = useDoomSlice(
    client,
    useCallback((view: doom.Doom) => ownsPlace(view, things(view), shape), [things, shape]),
  )
  const stands = useDoomSlice(client, standing)
  if (!owns || (ids.length === 0 && !stands)) return null
  const last = stands && changed !== null && [...changed.keys()].every((id) => mine.includes(id))
  return (
    <>
      <span className="px-2">{words.changedIn(shape)}</span>
      {last ? (
        <Button type="button" variant="muted" size="panel-caption" onClick={inAll}>
          {words.changeInAll}
        </Button>
      ) : null}
      <Button
        type="button"
        variant="muted"
        size="panel-caption"
        onClick={() => {
          const view = client.view()
          client.push(placeAgain(view, things(view), shape))
        }}
      >
        {words.sameAs(made)}
      </Button>
    </>
  )
}
