import type { FromSvgChild, SvgAsked } from "../svg-child.js"
import { endWithParent } from "../svg-watch.js"

const send = (message: FromSvgChild) => process.send?.(message)
const picture = {
  layers: [],
  box: { x: 0, y: 0, w: 1, h: 1 },
  cropped: false,
  space: { viewBox: [0, 0, 1, 1], box: { x: 0, y: 0, w: 1, h: 1 } },
  left: [],
  cut: [],
}
const stuck: Readonly<Record<string, (id: number) => void>> = {
  spin: (id) => {
    send({ id, slowest: '<path id="Coast"> (900 ms of drawing)' })
    for (;;);
  },
  grow: () => {
    const held: Uint8Array[] = []
    for (;;) held.push(new Uint8Array(8_000_000).fill(1))
  },
  die: () => process.exit(3),
  wait: () => {},
}

endWithParent()
process.on("message", ({ id, svg }: SvgAsked) => {
  const act = stuck[svg]
  if (act === undefined) send({ id, answer: { made: { ...picture, left: [svg] } } })
  else act(id)
})
send({ ready: true })
