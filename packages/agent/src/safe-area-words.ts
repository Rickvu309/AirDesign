import * as doom from "@airdesign/doom"
import { type Said, say } from "@airdesign/taste"

import { holder, moved, named } from "./layer-words.js"

export function safeNote(
  fold: doom.Doom,
  { node, top, bottom, backdrop, room }: Extract<doom.LayoutProblem, { code: "safe-area" }>,
): Said {
  if (backdrop)
    return say`${named(fold, node)}: its words reach where the phone app draws its own controls; keep its box, replace it with the same shape without text, and set those words in a text layer of their own between y ${room.top} and y ${room.bottom} of the page.`
  const said = say`${named(fold, node)}: it reaches where the phone app draws its own controls`
  const frame = doom.flows(fold, node) ? holder(fold, node) : undefined
  if (frame !== undefined)
    return say`${said}, and ${named(fold, frame)} lays it out; change that frame's padding or box until it sits between y ${room.top} and y ${room.bottom} of the page.`
  if (bottom - top > room.bottom - room.top)
    return say`${said}; fit it between y ${room.top} and y ${room.bottom} of the page.`
  return top < room.top
    ? say`${said}, at the top; move it ${moved(room.top - top)}, to start at y ${room.top} of the page.`
    : say`${said}, at the bottom; move it ${moved(room.bottom - bottom)}, to end at y ${room.bottom} of the page.`
}
