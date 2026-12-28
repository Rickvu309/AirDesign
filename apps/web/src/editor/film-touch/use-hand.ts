import * as doom from "@airdesign/doom"
import { useMemo, useState } from "react"
import { toast } from "@/components/ui/toast"
import { filmShapeCopy } from "@/copy/film-shape-copy"
import { type FilmCut, readFilm, type ReadLayers } from "@/film-read/read-film"
import type { EditorClient } from "../deck-session/index"
import { byHand, type Hand } from "./film-edit"
import { type Changed, inEveryShape, joinedTo, stillStands } from "./shape-change"
import { byHandIn } from "./shape-edit"

export type Format = {
  readonly client: EditorClient
  readonly shape: doom.FilmShape
  readonly made: doom.FilmShape
  readonly changed: Changed | null
  readonly standing: (view: doom.Doom) => boolean
  readonly inAll: () => void
}

type Looked = {
  readonly made: doom.FilmShape
  readonly other: doom.FilmShape | null
  readonly seen: (view: doom.Doom) => doom.Doom
}

export function useHand(
  client: EditorClient,
  layers: ReadLayers | null,
  { made, other, seen }: Looked,
): { readonly hand: Hand; readonly format: Format | null } {
  const [last, setLast] = useState<{ readonly shape: doom.FilmShape; readonly changed: Changed | null } | null>(null)
  const changed = last?.shape === other ? last.changed : null
  const refuse = () => toast.refusal(filmShapeCopy.everyFormat(made))
  const hand = useMemo(
    () =>
      other === null
        ? byHand(client, layers)
        : byHandIn(
            client,
            layers,
            { shape: other, seen },
            {
              refuse,
              onChange: (next) =>
                setLast((was) => ({
                  shape: other,
                  changed: joinedTo(was?.shape === other ? was.changed : null, next),
                })),
            },
          ),
    [client, layers, made, other, seen],
  )
  const format = useMemo(
    () =>
      other === null
        ? null
        : {
            ...{ client, shape: other, made, changed },
            standing: (view: doom.Doom) => changed !== null && stillStands(seen(view), changed),
            inAll: () => {
              if (changed === null) return
              const cutsOf = (view: doom.Doom): readonly FilmCut[] => readFilm(view, layers).cuts
              const writes = inEveryShape(client.view(), other, changed, cutsOf)
              if (writes === null) refuse()
              else if (client.push(writes).ok) setLast(null)
            },
          },
    [client, layers, made, other, seen, changed],
  )
  return { hand, format }
}
