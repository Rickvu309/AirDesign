import { graphemes, type NodeId } from "@airdesign/doom"

import { type Laid, type Played, settle, tidy } from "./act.js"

type Typing = { readonly target: NodeId; readonly hint?: NodeId | undefined; readonly rate: number }
type Answer = { readonly target: NodeId; readonly every: number }

const nearly = 0.9999
const caretRests = 1
const stops = /[.!?…](?=\s)|[。！？]/gu
const stopped = 11

export function type(laid: Laid, { target, hint, rate }: Typing): Played {
  const words = laid.text(target)
  const long = tidy(([...graphemes(words)].length + (words.match(stops)?.length ?? 0) * stopped) / rate)
  return {
    lands: {
      layer: target,
      at: 0,
      move: { for: long, feel: "even", caret: true, from: { typed: 0 }, to: { typed: nearly } },
    },
    beside: [
      { layer: target, at: long, move: { for: caretRests, feel: "cut", sound: "none", to: { typed: 1 } } },
      ...(hint === undefined
        ? []
        : [{ layer: hint, at: 0, move: { for: 0, feel: "cut" as const, to: { opacity: 0 } } }]),
    ],
  }
}

export function answer(_: Laid, { target, every }: Answer): Played {
  const comes = { opacity: 0, y: 6, blur: 3 }
  return {
    lands: { layer: target, at: 0, move: { for: 0.35, feel: settle, by: "word", every, from: comes } },
    beside: [],
  }
}
