import { storedPicture } from "@airdesign/catalog"

import type { Recorded } from "../deck-host.js"

type Box = readonly [x: number, y: number, w: number, h: number]

const boxed = ([x, y, w, h]: Box) => ({ x, y, w, h })
const line = (text: string, box: Box, sure = true) => ({ text, box: boxed(box), sure })
const picture = (pair: string) => storedPicture(pair.repeat(32))
const menu = [line("Potting", [36, 40, 110, 30]), line("Shelf plan", [36, 210, 108, 26])]
const add = line("Add plant", [1735, 55, 103, 26])
const still = { like: null, pointer: null }

export const recorded: Extract<Recorded, { readonly screens: unknown }> = {
  ok: true,
  seconds: 24,
  width: 1920,
  height: 1200,
  screens: [
    {
      ...still,
      from: 0,
      to: 2.4,
      picture: picture("a1"),
      words: [...menu, add, line("Fiddle fig", [410, 515, 98, 24], false)],
    },
    { ...still, from: 2.9, to: 5, picture: picture("a2"), words: [...menu, add, line("Save", [1165, 640, 52, 24])] },
    {
      ...still,
      from: 8.2,
      to: 9.6,
      picture: picture("a3"),
      words: [...menu, add, line("Swiss cheese plant", [690, 448, 206, 28]), line("Save", [1165, 640, 52, 24])],
    },
    {
      ...still,
      from: 13.1,
      to: 15,
      picture: picture("a4"),
      words: [...menu, add, line("Water today", [1722, 148, 130, 24])],
    },
    {
      ...still,
      from: 15.1,
      to: 18,
      pointer: boxed([102, 246, 78, 90]),
      picture: picture("a5"),
      words: [...menu, line("Email linh@potting.example for help", [1455, 148, 385, 26])],
    },
    { from: 18.1, to: 20, like: 3, pointer: null, picture: null, words: [] },
    { ...still, from: 20.6, to: 24, picture: picture("a7"), words: [...menu, line("Winter", [410, 803, 70, 24])] },
  ],
  events: [
    {
      from: 2.4,
      to: 2.9,
      did: "changed",
      box: boxed([594, 363, 732, 417]),
      by: 0,
      pointer: { x: 1795, y: 75 },
      pressed: boxed([1707, 36, 159, 63]),
      lit: null,
      waited: null,
    },
    {
      from: 5,
      to: 8.2,
      did: "typed",
      box: boxed([690, 447, 186, 30]),
      by: 0,
      pointer: { x: 905, y: 456 },
      pressed: null,
      lit: null,
      waited: null,
    },
    {
      from: 9.6,
      to: 13.1,
      did: "changed",
      box: boxed([411, 150, 1425, 1032]),
      by: 0,
      pointer: { x: 1210, y: 690 },
      pressed: null,
      lit: null,
      waited: boxed([1083, 618, 135, 63]),
    },
    {
      from: 15,
      to: 15.1,
      did: "changed",
      box: boxed([384, 36, 1482, 1146]),
      by: 0,
      pointer: { x: 135, y: 232 },
      pressed: null,
      lit: null,
      waited: null,
    },
    {
      from: 18,
      to: 18.1,
      did: "changed",
      box: boxed([384, 48, 1482, 1134]),
      by: 0,
      pointer: null,
      pressed: null,
      lit: null,
      waited: null,
    },
    {
      from: 20,
      to: 20.6,
      did: "scrolled",
      box: boxed([384, 48, 1479, 1134]),
      by: 630,
      pointer: { x: 1056, y: 762 },
      pressed: null,
      lit: null,
      waited: null,
    },
  ],
  touches: [],
  pointed: true,
}
