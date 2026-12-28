import * as doom from "@airdesign/doom"
import { useMemo, useState } from "react"
import { toast } from "@/components/ui/toast"
import { filmShapeCopy } from "@/copy/film-shape-copy"
import { readFilm, type ReadLayers } from "@/film-read/read-film"
import type { EditorClient } from "../deck-session/index"
import { placeAgain } from "../film-shape/index"
import { byHand, type CutsOf, type Hand } from "./film-edit"
import { type Changed, inEveryShape, joinedTo, stillStands, takenOut } from "./shape-change"
import { byHandIn } from "./shape-edit"
import { landing, type LostIn } from "./shape-lands"

export type Format = {
  readonly client: EditorClient
  readonly shape: doom.FilmShape
  readonly changed: Changed | null
  readonly lost: LostIn | null
  readonly standing: (view: doom.Doom) => boolean
  readonly made: doom.FilmShape
  readonly inAll: () => Promise<void>
  readonly asMade: () => Promise<void>
  readonly bringBack: () => void
  readonly moveOn: () => void
  readonly done: () => void
}

type Looked = {
  readonly made: doom.FilmShape
  readonly other: doom.FilmShape | null
  readonly seen: (view: doom.Doom) => doom.Doom
}
type Last = {
  readonly shape: doom.FilmShape
  readonly changed: Changed | null
  readonly lost?: LostIn
  readonly passed?: true
}

const passed = (was: Last | null): Last | null =>
  was === null || was.changed === null || takenOut(was.changed)
    ? null
    : { shape: was.shape, changed: was.changed, passed: true }

function forgetting(hand: Hand, forget: () => void): Hand {
  return {
    ...hand,
    push: (writes, options) => {
      const done = hand.push(writes, options)
      if (done.ok) forget()
      return done
    },
  }
}

export function useHand(
  client: EditorClient,
  layers: ReadLayers | null,
  { made, other, seen }: Looked,
): { readonly hand: Hand; readonly format: Format | null } {
  const [last, setLast] = useState<Last | null>(null)
  const { changed = null, lost = null } = last?.shape === other && last.passed !== true ? last : {}
  const refuse = () => toast.refusal(filmShapeCopy.everyFormat(made))
  const hand = useMemo(
    () =>
      other === null
        ? forgetting(byHand(client, layers), () => setLast(null))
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
  const format = useMemo((): Format | null => {
    if (other === null) return null
    const stands = (view: doom.Doom) => changed !== null && stillStands(seen(view), changed)
    const tried = async (
      make: (view: doom.Doom, change: Changed) => readonly doom.Write[] | null,
      {
        from,
        into,
      }: {
        readonly from: doom.FilmShape
        readonly into: (view: doom.Doom, change: Changed) => readonly doom.FilmShape[]
      },
    ) => {
      const lostIn = await landing(layers)
      const view = client.view()
      if (changed === null || !stands(view)) return
      const writes = make(view, changed)
      if (writes === null) {
        refuse()
        return
      }
      const found = lostIn(view, writes, changed, into(view, changed))
      if (found !== null) setLast({ shape: other, changed, lost: { ...found, from } })
      else if (client.push(writes).ok) setLast(null)
    }
    const cutsOf: CutsOf = (view) => readFilm(view, layers).cuts
    return {
      ...{ client, shape: other, made, changed, lost },
      standing: stands,
      inAll: () =>
        tried((view, change) => inEveryShape(view, other, change, cutsOf), {
          from: other,
          into: (view, change) =>
            takenOut(change) ? [] : [made, ...doom.shapesIn(view)].filter((each) => each !== other),
        }),
      asMade: () =>
        tried((view, change) => placeAgain(view, [...change.keys()], other), { from: made, into: () => [other] }),
      bringBack: () => {
        if (changed !== null) hand.push([...changed.keys()].map((node) => ({ node, prop: "hidden", value: false })))
      },
      moveOn: () => setLast(passed),
      done: () => setLast(null),
    }
  }, [client, hand, layers, made, other, seen, changed, lost])
  return { hand, format }
}
