import * as doom from "@airdesign/doom"
import type { FilmShot, OpenFilm } from "@airdesign/film"
import { fellBackFonts } from "@airdesign/render"
import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react"
import { type FilmRead, filmOf } from "@/film-read/read-film"
import { type LiveView, useDoomSlice } from "@/lib/doom-slice"
import type { Watched } from "@/lib/watched"

const folder = "airdesign-films"
const settled = 1200
const latest = 8000
const looks = { type: "image/webp", quality: 0.85 } as const
const head = 2

const directory = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(folder, { create: true })

async function nameOf(content: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(content))
  return `picture-${Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("")}`
}

export type FirstKept = { readonly address: string; readonly under: number }

async function readPicture(name: string): Promise<FirstKept | null> {
  try {
    const file = await (await (await directory()).getFileHandle(name)).getFile()
    if (file.size <= head) return null
    const under = new DataView(await file.slice(0, head).arrayBuffer()).getUint16(0)
    return { address: URL.createObjectURL(file.slice(head, file.size, looks.type)), under }
  } catch {
    return null
  }
}

async function keepPicture(name: string, picture: ImageBitmap, canvas: HTMLCanvasElement): Promise<void> {
  const foot = canvas.parentElement?.getBoundingClientRect().bottom ?? window.innerHeight
  const under = new DataView(new ArrayBuffer(head))
  under.setUint16(0, Math.max(0, Math.round(window.innerHeight - foot)))
  const sheet = new OffscreenCanvas(picture.width, picture.height)
  sheet.getContext("2d")?.drawImage(picture, 0, 0)
  const packed = await sheet.convertToBlob(looks)
  const writing = await (await (await directory()).getFileHandle(name, { create: true })).createWritable()
  await writing.write(new Blob([under, packed]))
  await writing.close()
}

type Known = {
  readonly content: string
  readonly name: string
  readonly kept: FirstKept | null
  readonly view: doom.Doom
  readonly slides: readonly doom.NodeId[]
}

const slidesFor = {
  edit: (view: doom.Doom) =>
    doom
      .slidesOf(view)
      .filter((slide) => doom.propOf(slide, "skipped") !== true)
      .slice(0, 1),
  watch: doom.slidesOf,
} as const

function useKeptPicture(client: LiveView, place: keyof typeof slidesFor, seen: (view: doom.Doom) => doom.Doom) {
  const select = useCallback(
    (now: doom.Doom) => {
      const view = seen(now)
      const slides = slidesFor[place](view).map(({ id }) => doom.slideKeyText(view, id))
      return slides.length === 0 ? "" : `${place} ${slides.join("\n")}`
    },
    [seen, place],
  )
  const content = useDoomSlice(client, select)
  const [known, setKnown] = useState<Known | null>(null)
  useEffect(() => {
    if (content === "") return
    let left = false
    let kept: FirstKept | null = null
    const view = seen(client.view())
    const slides = slidesFor[place](view).map(({ id }) => id)
    const look = async () => {
      const name = await nameOf(content)
      kept = await readPicture(name)
      if (!left) setKnown({ content, name, kept, view, slides })
      else if (kept !== null) URL.revokeObjectURL(kept.address)
    }
    look().catch(() => undefined)
    return () => {
      left = true
      if (kept !== null) URL.revokeObjectURL(kept.address)
    }
  }, [content, client, place, seen])
  return known?.content === content ? known : null
}

type Player = {
  readonly player: Pick<OpenFilm, "draw"> | null
  readonly trouble: string | null
  readonly canvas: HTMLCanvasElement | null
  readonly paints: Watched<number>
  readonly playing: Watched<boolean>
  readonly frame: Watched<number>
}
type Still = { readonly shot: FilmShot; readonly frame: number }
type Rest = { readonly still: Still | null; readonly rests: boolean; readonly acted: boolean }

function useStandIn(
  known: Known | null,
  { player, trouble, canvas, paints, playing }: Player,
  { still, rests, acted }: Rest,
): FirstKept | null {
  const [drawnFor, setDrawnFor] = useState<Still | null>(null)
  const lacks = useMemo(
    () => known !== null && still !== null && fellBackFonts(document, known.view, known.slides).length > 0,
    [known, still],
  )
  useEffect(() => {
    if (known === null || known.kept !== null || player === null || canvas === null || still === null || !rests) return
    let left = false
    let quiet: ReturnType<typeof setTimeout> | undefined
    const isWhole = () =>
      !left && !playing.get() && fellBackFonts(document, known.view, known.slides, true).length === 0
    const look = async () => {
      if (!isWhole()) return
      const { width, height } = canvas
      const picture = await player.draw(still.shot, still.frame, { width, height })
      if (picture !== null && isWhole()) await keepPicture(known.name, picture, canvas)
      picture?.close()
    }
    const wait = () => {
      clearTimeout(quiet)
      quiet = setTimeout(() => {
        look().catch(() => undefined)
      }, settled)
    }
    wait()
    const stop = paints.subscribe(wait)
    return () => {
      left = true
      stop()
      clearTimeout(quiet)
    }
  }, [known, player, canvas, paints, playing, still, rests])
  useLayoutEffect(() => {
    if (still === null || player === null || lacks) return
    const drawn = () => setDrawnFor(still)
    const late = setTimeout(drawn, latest)
    const stop = paints.subscribe(drawn)
    return () => {
      stop()
      clearTimeout(late)
    }
  }, [still, player, lacks, paints])
  const isDrawn = still !== null && drawnFor === still && !lacks
  const isLost = trouble === "browser" || trouble === "closed"
  return acted || isDrawn || isLost ? null : (known?.kept ?? null)
}

function useMoved({ frame, playing, canvas }: Player): Omit<Rest, "still"> {
  const rests = useSyncExternalStore(
    (changed) => {
      const stops = [frame.subscribe(changed), playing.subscribe(changed)]
      return () => stops.forEach((stop) => stop())
    },
    () => frame.get() === 0 && !playing.get(),
  )
  const [acted, setActed] = useState(false)
  if (!rests && !acted) setActed(true)
  useEffect(() => {
    const press = ({ target }: Event) => {
      if (target instanceof Node && canvas?.parentElement?.contains(target) === true) setActed(true)
    }
    window.addEventListener("pointerdown", press, { capture: true })
    return () => window.removeEventListener("pointerdown", press, { capture: true })
  }, [canvas])
  return { rests, acted }
}

export function useFirstInEditor(
  client: LiveView,
  player: Player,
  read: FilmRead,
  seen: (view: doom.Doom) => doom.Doom,
): FirstKept | null {
  const still = useMemo(() => {
    const shot = read.waits ? undefined : filmOf(read)?.shots.find(({ skipped }) => skipped !== true)
    return shot === undefined ? null : { shot, frame: 0 }
  }, [read])
  return useStandIn(useKeptPicture(client, "edit", seen), player, { ...useMoved(player), still })
}

const asMade = (view: doom.Doom) => view

export function useFirstInPlayer(client: LiveView, player: Player, rest: Rest): FirstKept | null {
  return useStandIn(useKeptPicture(client, "watch", asMade), player, rest)
}
