import { type Hex, invertMatrix, multiplyMatrix, roundedRectPath } from "@airdesign/doom"
import { seeded } from "../../pose/noise.js"
import { clamp } from "../../pose/numbers.js"
import { lay, type Layer, type Region, setMatrix, type Sheet, type Sheets, swap, type Tools } from "../brush.js"
import { onceThere } from "../feel.js"
import { around, by, cornersIn, type Matrix } from "../geometry.js"
import { hexOf } from "../hex.js"
import { type Join, joinedAt } from "../join/join.js"
import { meaner, type Moment, stepsFor } from "../mean.js"
import type { Way } from "../smear.js"
import type { GroundTurn, MovingGround, Side } from "../shot.js"
import { ramp, steps } from "./colors.js"
import { dots } from "./dots.js"
import { fine, flow } from "./flow.js"

export type When = { readonly beat: number; readonly during: Moment; readonly way?: Way }

type Seen = When & {
  readonly view: Matrix
  readonly outer: Matrix
  readonly width: number
  readonly height: number
  readonly tall: number
}

const grain = { side: 128, most: 7 }
const spills = 0.01
const nearly = 1e-6

export const joinOf = ({ from, side }: GroundTurn, view: Matrix): Join => {
  if (from !== undefined) {
    const area = around(cornersIn(view, from))
    return { how: "grow", card: { area, radius: Math.min(area.w, area.h) / 2, reach: 0 } }
  }
  return side === undefined ? { how: "fade" } : { how: "wipe", side }
}

export function standing({ colors, turns = [] }: MovingGround, beat: number) {
  const begun = turns.filter(({ at }) => at < beat).sort((one, other) => one.at - other.at)
  const over = begun.findLastIndex((turn) => turn.at + turn.beats <= beat)
  return { colors: begun[over]?.colors ?? colors, turning: begun.slice(over + 1) }
}

export function mover({ sheet, path }: Tools, pool: Sheets) {
  const mean = meaner(pool)
  const ramps = new Map<string, Uint8ClampedArray>()
  const flows = new Map<string, Layer>()
  let shown = ""
  const feels = new Map<GroundTurn, (time: number) => number>()
  let dither: Sheet | undefined

  function rampOf(colors: readonly Hex[]): Uint8ClampedArray {
    const key = colors.join()
    const held = ramps.get(key) ?? ramp(colors)
    ramps.set(key, held)
    return held
  }

  function pixels(width: number, height: number, fill: (data: Uint8ClampedArray) => void): Sheet {
    const canvas = sheet(width, height)
    const brush = canvas.getContext("2d")!
    const image = brush.createImageData(width, height)
    fill(image.data)
    brush.putImageData(image, 0, 0)
    return canvas
  }

  const grained = () =>
    (dither ??= pixels(grain.side, grain.side, (data) => {
      const random = seeded(5)
      for (let at = 0; at < data.length; at += 4) {
        const level = random() - random()
        data.fill(level > 0 ? 255 : 0, at, at + 3)
        data[at + 3] = Math.abs(level) * grain.most
      }
    }))

  function flowIn(region: Region, side: Side, colors: readonly Hex[], beat: number, room: Seen): Layer {
    const { width, height, outer } = room
    const now = [beat.toFixed(6), width, height, ...outer, ...Object.values(region)].join()
    if (now !== shown) {
      for (const each of flows.values()) pool.give(each)
      flows.clear()
      shown = now
    }
    const key = [...colors, side].join()
    const held = flows.get(key)
    if (held !== undefined) return held
    const made = pool.take(region)
    const { brush } = made
    const small = pixels(fine.w, fine.h, (data) => {
      flow(rampOf(colors), { w: width, h: height }, side, beat, data)
    })
    brush.fillStyle = colors[0]!
    brush.fillRect(0, 0, region.w, region.h)
    brush.imageSmoothingEnabled = true
    brush.imageSmoothingQuality = "high"
    setMatrix(brush, outer, region)
    const [across, down] = [width * spills, height * spills]
    brush.drawImage(small, -across, -down, width + 2 * across, height + 2 * down)
    brush.setTransform(1, 0, 0, 1, 0, 0)
    const first = (from: number) => -(((from % grain.side) + grain.side) % grain.side)
    for (let y = first(region.y); y < region.h; y += grain.side)
      for (let x = first(region.x); x < region.w; x += grain.side) brush.drawImage(grained(), x, y)
    flows.set(key, made)
    return made
  }

  function layDots(
    { brush, region }: Layer,
    { waves = [] }: MovingGround,
    colors: readonly Hex[],
    { view, tall, beat }: Seen,
  ) {
    const seen = around(cornersIn(invertMatrix(view), region))
    setMatrix(brush, view, region)
    const lights = rampOf(colors.length > 1 ? colors.slice(1) : colors)
    for (const { x, y, r, lit } of dots(seen, tall, waves, beat)) {
      const from = Math.round(clamp(lit) * (steps - 1)) * 3
      brush.fillStyle = hexOf(Array.from(lights.slice(from, from + 3)))
      brush.beginPath()
      brush.arc(x, y, r, 0, 2 * Math.PI)
      brush.fill()
    }
  }

  function layOne(layer: Layer, ground: MovingGround, colors: readonly Hex[], seen: Seen) {
    const { brush, region } = layer
    if (ground.look === "flow") {
      const { side = "bottom", start = 0 } = ground
      lay(layer, flowIn(region, side, colors, start + (seen.during.open + seen.during.close) / 2, seen))
      return
    }
    brush.save()
    brush.setTransform(1, 0, 0, 1, 0, 0)
    brush.fillStyle = colors[0]!
    brush.fillRect(0, 0, region.w, region.h)
    if (ground.look === "dots") layDots(layer, ground, colors, seen)
    brush.restore()
  }

  function turnAt(turn: GroundTurn, { view, way, outer, width, height }: Seen, beat: number) {
    const feel = feels.get(turn) ?? onceThere(turn.ease ?? "soft")
    feels.set(turn, feel)
    const time = feel((beat - turn.at) / turn.beats)
    const own = joinOf(turn, multiplyMatrix(invertMatrix(outer), way?.(beat) ?? view))
    const { laid } = joinedAt(own, { w: width, h: height }, clamp(time, nearly, 1 - nearly))
    return { begun: time > 0, done: time >= 1, ...laid.find(({ shot }) => shot === "after")! }
  }

  function travelOf(turn: GroundTurn, seen: Seen): number {
    const cornersAt = (beat: number) => {
      const { clip } = turnAt(turn, seen, beat)
      return clip === undefined ? [] : cornersIn(seen.outer, clip.area)
    }
    const to = cornersAt(seen.during.close)
    return Math.max(0, ...cornersAt(seen.during.open).map(({ x, y }, at) => Math.hypot(to[at]!.x - x, to[at]!.y - y)))
  }

  function layTurn(layer: Layer, turn: GroundTurn, over: Layer, seen: Seen) {
    const { begun, done, clip, opacity } = turnAt(turn, seen, seen.beat)
    if (!begun) return
    const { brush, region } = layer
    brush.save()
    if (!done && clip !== undefined) {
      const { x, y, w, h } = clip.area
      setMatrix(brush, multiplyMatrix(seen.outer, by(x, y)), region)
      brush.clip(path(roundedRectPath(w, h, [clip.radius, clip.radius, clip.radius, clip.radius])))
    }
    lay(layer, over, done ? 1 : opacity)
    brush.restore()
  }

  return function layMoving(layer: Layer, ground: MovingGround, seen: Seen) {
    const { beat, during } = seen
    const { colors, turning } = standing(ground, during.close)
    layOne(layer, ground, colors, seen)
    if (turning.length === 0) return
    const { region } = layer
    const pictures = turning.map((turn) => {
      const over = pool.take(region)
      layOne(over, ground, turn.colors, seen)
      return over
    })
    const turned = (into: Layer, at: number) => {
      for (const [index, turn] of turning.entries()) layTurn(into, turn, pictures[index]!, { ...seen, beat: at })
    }
    const steps = stepsFor(Math.max(...turning.map((turn) => travelOf(turn, seen))), during.most)
    if (steps === 1) turned(layer, beat)
    else {
      const total = mean(region, steps, during, (into, at) => {
        lay(into, layer)
        turned(into, at)
      })
      swap(layer, total)
      pool.give(total)
    }
    for (const each of pictures) pool.give(each)
  }
}
