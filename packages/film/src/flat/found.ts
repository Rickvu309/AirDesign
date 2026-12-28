import type { Seen } from "../work/messages.js"
import { around } from "./geometry.js"
import { playedOf, playerOf } from "./played.js"
import type { FlatShot } from "./shot.js"

const undrawn = () => {
  throw new Error("this only finds layers, and draws none")
}
const nothing = {
  typeface: { shaped: undrawn, outline: undrawn, paint: undrawn },
  pictures: undrawn,
  icons: undrawn,
}
const players = new WeakMap<FlatShot, ReturnType<typeof playerOf>>()

function playerFor(shot: FlatShot) {
  const player = players.get(shot) ?? playerOf(playedOf(shot), { sheet: undrawn, path: undrawn }, nothing)
  players.set(shot, player)
  return player
}

export function foundIn(shot: FlatShot, beat: number, at: { readonly x: number; readonly y: number }): Seen {
  const player = playerFor(shot)
  const [width, height] = [1, shot.size.h / shot.size.w]
  const ids = shot.layers.map(({ id }) => id)
  const boxes = player.painter.cornersOf(ids, { width, height }, beat, player.outerAt(beat)).map((corners) => {
    if (corners === null) return null
    const { x, y, w, h } = around(corners)
    return { x, y: y / height, width: w, height: h / height }
  })
  const slot = boxes.findLastIndex(
    (box) => box !== null && at.x >= box.x && at.x <= box.x + box.width && at.y >= box.y && at.y <= box.y + box.height,
  )
  return { boxes, letters: [], hit: slot < 0 ? null : { slot }, layers: player.placed(beat) }
}
