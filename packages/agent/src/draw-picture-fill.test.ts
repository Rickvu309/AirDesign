import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"

const photo = { image: "https://images.example.com/a.png" }
const fills = [
  ["a picture", photo],
  ["a stack holding a picture", ["accent1", { ...photo, opacity: 0.5 }]],
] as const

describe("a drawn path's fill", () => {
  it.each(fills)("refuses %s on a new path and saves nothing", async (_, fill) => {
    const { run, view } = await canvas()
    const before = view()
    const drawn = await run(`draw({parent,paths:[{d:"M20 20L40 40"},{d:"M0 0H100V20Z",fill:${JSON.stringify(fill)}}]})`)
    expect(drawn.fields).toMatchObject({ ok: false, refusal: "field" })
    expect(view()).toBe(before)
  })

  it.each(fills)("refuses %s when it redraws a path", async (_, fill) => {
    const { draw, run, view } = await canvas()
    const [first] = await draw([{ d: "M0 0H100V20Z", fill: "accent1" }])
    const frame = doom.parentOf(first!)!.id
    const before = view()
    const redrawn = await run(
      `draw({parent:"${frame}",paths:[{target:"${first!.id}",d:"M0 0H100V40Z",fill:${JSON.stringify(fill)}}]})`,
    )
    expect(redrawn.fields).toMatchObject({ ok: false, refusal: "field" })
    expect(view()).toBe(before)
  })
})
