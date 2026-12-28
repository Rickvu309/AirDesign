import type { Resolved, ResolvedPaint } from "@airdesign/doom"
import type { Picture } from "../flat/fills.js"
import { type Clock, clockOf, momentIn, type Play } from "../flat/plays.js"
import type { FlatShot } from "../flat/shot.js"
import type { Clip } from "../photo/clip.js"

type Roll = {
  readonly asset: string
  readonly play: Play
  readonly clock: Clock
  readonly starts: number
  readonly shows: (beat: number) => boolean
}
type Screen = { readonly canvas: OffscreenCanvas; frame: number; broken: number }

const carriedFor = ({ same }: FlatShot): number =>
  same === undefined ? 0 : Math.max(same.beats, ...same.pairs.map(({ at = 0, beats = same.beats }) => at + beats))

export function rollsIn({ before, next, ...own }: FlatShot, moving: Pick<ReadonlySet<string>, "has" | "size">) {
  const rolls = new Map<string, Roll>()

  function rolled(shot: FlatShot, starts: number, shows: Roll["shows"]): FlatShot {
    const named = (id: string, paint: ResolvedPaint): ResolvedPaint => {
      if (paint.kind !== "image" || !moving.has(paint.asset)) return paint
      const name = `${String(starts)} ${id} ${paint.asset}`
      const play = shot.plays?.[id] ?? {}
      rolls.set(name, { asset: paint.asset, play, clock: clockOf(play, shot.motion[id] ?? []), starts, shows })
      return { ...paint, asset: name }
    }
    const each = (node: Resolved): Resolved => ({
      ...node,
      fills: node.fills.map((paint) => named(node.id, paint)),
      strokes: node.strokes.map((paint) => named(node.id, paint)),
      children: node.children.map(each),
    })
    const { ground } = shot
    return {
      ...shot,
      ground: ground === null || ground.kind === "moving" ? ground : named(shot.id, ground),
      layers: shot.layers.map(each),
    }
  }

  if (moving.size === 0) return { shot: { ...own, ...(before && { before }), ...(next && { next }) }, rolls }
  const [came, goes] = [(own.join?.beats ?? 0) / 2, (next?.join?.beats ?? 0) / 2]
  const left = own.join?.lasts ?? before?.beats ?? 0
  const lasts = next?.join?.lasts ?? own.beats
  const until = Math.max(came, carriedFor(own))
  return {
    shot: {
      ...rolled(own, 0, () => true),
      ...(before && { before: rolled(before, -left, (beat) => beat <= until) }),
      ...(next && { next: rolled(next, lasts, (beat) => beat >= lasts - goes) }),
    },
    rolls,
  }
}

export function screensOf(
  rolls: ReadonlyMap<string, Roll>,
  open: (asset: string) => Promise<Clip>,
  opened: Map<string, Clip>,
) {
  const screens = new Map<string, Screen>()
  const clips = new Map<string, Promise<Clip>>()
  let left = false

  async function clipFor(name: string, asset: string): Promise<Clip> {
    const ready = opened.get(asset)
    const clip = clips.get(name) ?? (ready === undefined ? open(asset) : Promise.resolve(ready))
    if (!clips.has(name)) opened.delete(asset)
    clips.set(name, clip)
    return clip
  }

  function clear() {
    for (const { close } of opened.values()) close()
    opened.clear()
    for (const clip of clips.values())
      clip.then(
        ({ close }) => {
          close()
        },
        () => undefined,
      )
    clips.clear()
  }

  async function show(name: string, roll: Roll, beat: number, secondsPerBeat: number): Promise<void> {
    const { asset, play, clock, starts } = roll
    const { size, lasts, frameAt, show: showIn } = await clipFor(name, asset)
    const frame = frameAt(momentIn(clock(beat - starts, secondsPerBeat), lasts, play))
    const screen = screens.get(name) ?? {
      canvas: new OffscreenCanvas(size.width, size.height),
      frame: -1,
      broken: Infinity,
    }
    screens.set(name, screen)
    if (screen.frame === frame) return
    if (frame >= screen.broken) throw new Error("this video is damaged")
    try {
      await showIn(frame, (draw) => {
        draw(screen.canvas.getContext("2d")!, 0, 0, size.width, size.height)
      })
      screen.frame = frame
    } catch (error) {
      screen.broken = frame
      throw error
    }
  }

  async function turn(beat: number, secondsPerBeat: number): Promise<readonly string[]> {
    const lost: string[] = []
    const each = [...rolls].map(async ([name, roll]) => {
      try {
        if (roll.shows(beat)) await show(name, roll, beat, secondsPerBeat)
      } catch (error) {
        lost.push(`${roll.asset}: ${String(error)}`)
      }
    })
    await Promise.all(each)
    if (left) clear()
    return [...new Set(lost)]
  }

  const picture = (name: string): Picture | undefined => {
    const screen = screens.get(name)
    if (screen === undefined || screen.frame < 0) return undefined
    const { canvas, frame } = screen
    return { source: canvas, width: canvas.width, height: canvas.height, frame }
  }

  const leave = () => {
    left = true
    clear()
  }

  return { turn, picture, leave }
}
