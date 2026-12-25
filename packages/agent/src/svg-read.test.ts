import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"

const art = `<svg><g id="Arch"><rect id="Left post" x="100" y="300" width="60" height="400"/><rect id="Right post" x="740" y="300" width="60" height="400"/></g></svg>`

async function captioned(x: number) {
  const { run } = await canvas()
  const answer =
    await run(`insert({parent, kind: "text", text: "Open to all", box: {x: ${x}, y: 400, w: 300, h: 80}, size: 40})
    const art = draw({parent, svg: ${JSON.stringify(art)}})
    ;({ art: art.id, read: get({ target: art.id }), found: get({ target: parent }).problems })`)
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  return answer.fields.result as {
    read: { name: string; nodes: readonly { name?: string }[] }
    found: readonly { code: string }[]
  }
}
const overlaps = (found: readonly { code: string }[]) => found.filter(({ code }) => code.includes("overlap"))

it("reads back the name of each drawn part", async () => {
  const { read } = await captioned(300)
  expect(read.name).toBe("Drawing")
  expect(read.nodes.map(({ name }) => name)).toEqual(expect.arrayContaining(["Arch", "Left post", "Right post"]))
})

it("finds words under a drawn part, and none in the open space between two parts", async () => {
  expect(overlaps((await captioned(300)).found)).toEqual([])
  expect(overlaps((await captioned(100)).found)).not.toEqual([])
})
