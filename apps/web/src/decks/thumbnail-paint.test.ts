import { describe, expect, it } from "vitest"
import { paintedOnce } from "./thumbnail-paint"

function painter() {
  const painted: string[] = []
  const gate = { slides: true, running: 0, most: 0 }
  const paint = async (deck: string, rev: number) => {
    gate.running += 1
    gate.most = Math.max(gate.most, gate.running)
    await Promise.resolve()
    painted.push(`${deck}:${String(rev)}`)
    gate.running -= 1
    return gate.slides ? { markup: `<div>${deck}@${String(rev)}</div>`, size: { width: 1440, height: 1080 } } : null
  }
  return { painted, gate, once: paintedOnce(paint) }
}

describe("paintedOnce", () => {
  it("paints a deck once per revision and hands the same markup back", async () => {
    const { painted, once } = painter()
    const first = await once("a", 5)
    expect(await once("a", 5)).toBe(first)
    expect(painted).toEqual(["a:5"])
  })

  it("paints again when the revision moves", async () => {
    const { painted, once } = painter()
    await once("a", 5)
    await once("a", 6)
    expect(painted).toEqual(["a:5", "a:6"])
  })

  it("shares one paint between callers that ask while it runs", async () => {
    const { painted, once } = painter()
    const [first, second] = await Promise.all([once("a", 1), once("a", 1)])
    expect(first).toBe(second)
    expect(painted).toEqual(["a:1"])
  })

  it("paints every deck asked at once, so one slow deck does not hold back the rest", async () => {
    const { painted, gate, once } = painter()
    await Promise.all(["a", "b", "c"].map((deck) => once(deck, 1)))
    expect(new Set(painted)).toEqual(new Set(["a:1", "b:1", "c:1"]))
    expect(gate.most).toBe(3)
  })

  it("does not keep a deck that could not be painted", async () => {
    const { painted, gate, once } = painter()
    gate.slides = false
    expect(await once("a", 1)).toBeNull()
    gate.slides = true
    expect((await once("a", 1))?.markup).toBe("<div>a@1</div>")
    expect(painted).toEqual(["a:1", "a:1"])
  })

  it("paints a picture with something missing again the next time", async () => {
    let missing = true
    const once = paintedOnce(async () => ({ markup: "<img>", size: { width: 16, height: 9 }, partial: missing }))
    expect((await once("a", 1))?.partial).toBe(true)
    missing = false
    expect((await once("a", 1))?.partial).toBe(false)
  })

  it("does not stop the line when a paint throws", async () => {
    const once = paintedOnce(async (deck) => {
      if (deck === "a") throw new Error("boom")
      return { markup: "<div/>", size: { width: 1920, height: 1080 } }
    })
    expect(await once("a", 1)).toBeNull()
    expect((await once("b", 1))?.markup).toBe("<div/>")
  })
})
