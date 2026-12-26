import type { SlideScreenshots } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { reportSlideScreenshots, slideKey, unresolvedAssets } from "./slide-screenshot-report"
import { testTheme } from "@airdesign/doom/testing"

const asset = "a".repeat(64)

function twoSlides() {
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: [{ children: [] }, { children: [] }],
  })
  return { view: grown.doom, slides: grown.slides }
}

function recorder(missing: (index: number) => readonly doom.NodeId[]) {
  const sent: { keys: string[]; images: SlideScreenshots["images"] }[] = []
  return {
    sent,
    send: async (screenshots: SlideScreenshots) => {
      sent.push({ keys: screenshots.keys.map((each) => each.slide), images: screenshots.images })
      return missing(sent.length - 1)
    },
  }
}

describe("the key of a slide", () => {
  it("is the hex sha-256 of the text that says how the slide looks, so the server computes the same", async () => {
    const { view, slides } = twoSlides()
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(doom.slideKeyText(view, slides[0]!)))
    const expected = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
    expect(await slideKey(view, slides[0]!)).toBe(expected)
    expect(expected).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe("reporting the screenshots of a deck's slides", () => {
  it("sends every slide's key first, then one screenshot for each slide the server still wants", async () => {
    const { view, slides } = twoSlides()
    const server = recorder((index) => (index === 0 ? slides : index === 1 ? [slides[1]!] : []))
    const painted: string[] = []
    const moments = [{ beat: 0, things: [null], letters: [] }]
    await reportSlideScreenshots({
      view,
      send: server.send,
      capture: async (slide) => {
        painted.push(slide)
        return slide === slides[0] ? `data-${slide}` : { data: `data-${slide}`, moments }
      },
      ready: () => true,
      current: () => true,
    })
    expect(server.sent.map((each) => each.keys)).toEqual([slides, slides, slides])
    expect(painted).toEqual(slides)
    expect(server.sent[1]!.images).toEqual([
      { slide: slides[0], key: await slideKey(view, slides[0]!), type: "image/jpeg", data: `data-${slides[0]}` },
    ])
    expect(server.sent[2]!.images[0]).toMatchObject({ slide: slides[1], data: `data-${slides[1]}`, moments })
  })

  it("sends a picture again without its moments when the server does not take them", async () => {
    const { view, slides } = twoSlides()
    const sent: SlideScreenshots["images"][] = []
    await reportSlideScreenshots({
      view,
      send: async ({ images }) => {
        sent.push(images)
        if (images.length === 0) return [slides[0]!]
        return images[0]!.moments === undefined ? [] : null
      },
      capture: async () => ({ data: "seen", moments: [] }),
      ready: () => true,
      current: () => true,
    })
    expect(sent.map(([image]) => image && [image.data, image.moments])).toEqual([
      undefined,
      ["seen", []],
      ["seen", undefined],
    ])
  })

  it("paints nothing for a slide whose picture bytes are not on this device yet, and moves on", async () => {
    const { view, slides } = twoSlides()
    const server = recorder((index) => (index === 0 ? slides : []))
    const painted: string[] = []
    await reportSlideScreenshots({
      view,
      send: server.send,
      capture: async (slide) => {
        painted.push(slide)
        return "data"
      },
      ready: (slide) => slide !== slides[0],
      current: () => true,
    })
    expect(painted).toEqual([slides[1]])
  })

  it("drops a screenshot painted after the deck moved on from the revision it is reporting", async () => {
    const { view, slides } = twoSlides()
    const server = recorder(() => slides)
    let alive = true
    await reportSlideScreenshots({
      view,
      send: server.send,
      capture: async () => {
        alive = false
        return "data"
      },
      ready: () => true,
      current: () => alive,
    })
    expect(server.sent).toHaveLength(1)
  })

  it("stops when the server cannot be reached, and says so", async () => {
    const { view } = twoSlides()
    const painted: string[] = []
    const reached = await reportSlideScreenshots({
      view,
      send: async () => null,
      capture: async (slide) => {
        painted.push(slide)
        return "data"
      },
      ready: () => true,
      current: () => true,
    })
    expect(painted).toEqual([])
    expect(reached).toBe(false)
  })

  it("says it reached the server when it ran to the end", async () => {
    const { view } = twoSlides()
    expect(
      await reportSlideScreenshots({
        view,
        send: async () => [],
        capture: async () => null,
        ready: () => true,
        current: () => true,
      }),
    ).toBe(true)
  })

  it("sends no screenshot for a slide that could not be painted", async () => {
    const { view, slides } = twoSlides()
    const server = recorder((index) => (index === 0 ? [slides[0]!] : []))
    await reportSlideScreenshots({
      view,
      send: server.send,
      capture: async () => null,
      ready: () => true,
      current: () => true,
    })
    expect(server.sent).toHaveLength(1)
  })
})

describe("the pictures a slide waits for", () => {
  it("names each stored picture the slide uses that this device does not hold", () => {
    const { doom: view, slides } = doom.doomFromTree({
      theme: testTheme,
      slides: [
        {
          children: [
            { type: "shape", props: { fills: [{ kind: "image", asset, fit: "fill" }] } },
            { type: "shape", props: { fills: [{ kind: "solid", color: { var: "accent1" } }] } },
          ],
        },
      ],
    })
    expect(unresolvedAssets(view, slides[0]!, () => undefined)).toEqual([asset])
    expect(unresolvedAssets(view, slides[0]!, () => "blob:1")).toEqual([])
  })
})

it("finds a missing picture under a slide an older build nested 4,800 frames deep", () => {
  const box = { x: 0, y: 0, w: 10, h: 10, rotation: 0, flipH: false, flipV: false }
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: [
      { children: [{ type: "shape", name: "leaf", props: { box, fills: [{ kind: "image", asset, fit: "fill" }] } }] },
    ],
  })
  const json = doom.foldToJson(grown.doom) as { nodes: Record<string, Record<string, unknown>> }
  let holder: string = grown.slides[0]!
  for (let at = 0; at < 4_800; at += 1) {
    const id = `d:${String(at)}`
    json.nodes[id] = { id, rev: 1, type: "frame", parent: { id: holder, at: "a0" }, box }
    holder = id
  }
  json.nodes[grown.ids.leaf!]!.parent = { id: holder, at: "a0" }
  expect(unresolvedAssets(doom.readFold(json)!, grown.slides[0]!, () => undefined)).toEqual([asset])
})
