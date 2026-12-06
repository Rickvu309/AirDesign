import * as doom from "@airdesign/doom"
import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, describe, expect, it, vi } from "vitest"
import { deckLocale, DoomSlide, SlidePaint, useDoomSlide, useSlideViews } from "./index.js"
import { testTheme } from "@airdesign/doom/testing"

const roots: ReturnType<typeof createRoot>[] = []

afterEach(async () => {
  vi.restoreAllMocks()
  for (const root of roots.splice(0)) await act(async () => root.unmount())
})

const spot = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })

describe("DoomSlide", () => {
  it("paints the slide at the width it is given, scaled from the deck's size, once its text is measured", async () => {
    const grown = doom.doomFromTree({
      theme: testTheme,
      slides: [
        {
          children: [
            {
              type: "shape",
              name: "words",
              props: {
                box: spot(100, 100, 600, 100),
                text: { chars: "Revenue", spans: [], paras: [{}], style: "title", resize: "height", alignV: "top" },
              },
            },
            {
              type: "shape",
              name: "box",
              props: { box: spot(100, 300, 200, 100), fills: [{ kind: "solid", color: { var: "accent1" } }] },
            },
          ],
        },
      ],
    })
    const host = document.createElement("div")
    document.body.append(host)
    const root = createRoot(host)
    roots.push(root)
    await act(async () =>
      root.render(createElement(DoomSlide, { doom: grown.doom, slide: grown.slides[0]!, width: 960 })),
    )
    const slide = host.querySelector<HTMLElement>("[data-doom-slide]")
    expect(slide?.style.width).toBe("960px")
    expect(slide?.style.height).toBe("540px")
    expect(host.querySelector("[data-fonts-pending]")).toBeNull()
    expect(host.querySelectorAll("[data-node]")).toHaveLength(2)
    expect(host.querySelector("[data-line]")?.textContent).toBe("Revenue")
    expect(slide?.firstElementChild?.getAttribute("style")).toContain("scale(0.5)")
  })

  it("marks SlidePaint as pending fonts only while fontsPending is set", async () => {
    const host = document.createElement("div")
    document.body.append(host)
    const root = createRoot(host)
    roots.push(root)
    const base = { nodes: [], background: [], size: { w: 1920, h: 1080 }, width: 960 }
    await act(async () => root.render(createElement(SlidePaint, { ...base, fontsPending: true })))
    expect(host.querySelectorAll("[data-fonts-pending]")).toHaveLength(1)
    await act(async () => root.render(createElement(SlidePaint, { ...base, fontsPending: false })))
    expect(host.querySelectorAll("[data-fonts-pending]")).toHaveLength(0)
  })
})

it("keeps the deck locale while typing and rechecks it when a draft changes the deck's language evidence", () => {
  const base = doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        children: [
          {
            type: "shape",
            name: "words",
            props: { box: spot(100, 100, 600, 100), text: doom.textFromMarkdown("まとめ", "title") },
          },
          {
            type: "shape",
            name: "title",
            props: { box: spot(100, 220, 600, 100), text: doom.textFromMarkdown("東京本社", "title") },
          },
        ],
      },
    ],
  })
  const typedOn = (layer: doom.NodeId, chars: string) => [
    { node: layer, prop: "text" as const, value: doom.textFromMarkdown(chars, "title") },
  ]
  const draft = (writes: readonly doom.Write[]) =>
    doom.viewOf(base.doom, [{ once: "typing", author: { kind: "person", id: "typist" }, writes }])
  const { words, title } = base.ids
  if (words === undefined || title === undefined) throw new Error("Missing text layers")
  const japanese = typedOn(title, "営業報告")
  const english = typedOn(words, "Summary")
  expect(deckLocale(draft(japanese), { before: base.doom, writes: japanese })).toBe("ja")
  expect(deckLocale(draft(english), { before: base.doom, writes: english })).toBe("und")
})

describe("useDoomSlide", () => {
  const fill = [{ kind: "solid", color: { var: "accent1" } }] as const
  const grown = () =>
    doom.doomFromTree({
      theme: testTheme,
      slides: [
        { children: [{ type: "shape", name: "a", props: { box: spot(0, 0, 10, 10), fills: fill } }] },
        { children: [{ type: "shape", name: "b", props: { box: spot(0, 0, 10, 10), fills: fill } }] },
      ],
    })
  const edited = (view: doom.Doom, node: doom.NodeId, prop: doom.Write["prop"], value: unknown) =>
    doom.viewOf(view, [{ once: "edit", author: { kind: "person", id: "t" }, writes: [{ node, prop, value }] }])

  async function solved(views: readonly doom.Doom[], slide: doom.NodeId) {
    const seen: (readonly doom.Resolved[] | null)[] = []
    function Probe(props: { readonly view: doom.Doom }) {
      seen.push(useDoomSlide(props.view, slide).nodes)
      return null
    }
    const root = createRoot(document.body.appendChild(document.createElement("div")))
    roots.push(root)
    for (const view of views) await act(async () => root.render(createElement(Probe, { view })))
    return new Set(seen).size
  }

  it("keeps a slide's solved layers when an edit lands on another slide", async () => {
    const { doom: view, slides, ids } = grown()
    expect(await solved([view, edited(view, ids.a!, "box", spot(5, 5, 10, 10))], slides[1]!)).toBe(1)
    expect(await solved([view, edited(view, ids.a!, "box", spot(5, 5, 10, 10))], slides[0]!)).toBe(2)
  })

  it("solves again when a layer leaves the slide or the deck's size changes", async () => {
    const { doom: view, slides, ids } = grown()
    const deck = [...view.nodes.values()].find((node) => node.type === "deck")!.id
    expect(await solved([view, edited(view, ids.b!, "parent", null)], slides[1]!)).toBe(2)
    expect(await solved([view, edited(view, deck, "size", { w: 1280, h: 720 })], slides[1]!)).toBe(2)
  })
})

describe("useSlideViews", () => {
  it("hands each slide a new view only when an edit changes what that slide paints", async () => {
    const fill = [{ kind: "solid", color: { var: "accent1" } }] as const
    const {
      doom: view,
      slides,
      ids,
    } = doom.doomFromTree({
      theme: testTheme,
      slides: [
        { children: [{ type: "shape", name: "a", props: { box: spot(0, 0, 10, 10), fills: fill } }] },
        { children: [{ type: "shape", name: "b", props: { box: spot(0, 0, 10, 10), fills: fill } }] },
      ],
    })
    const moved = doom.viewOf(view, [
      {
        once: "edit",
        author: { kind: "person", id: "t" },
        writes: [{ node: ids.a!, prop: "box", value: spot(5, 5, 10, 10) }],
      },
    ])
    const seen: (readonly doom.Doom[])[] = []
    function Probe(props: { readonly view: doom.Doom }) {
      seen.push(useSlideViews(props.view, slides))
      return null
    }
    const root = createRoot(document.body.appendChild(document.createElement("div")))
    roots.push(root)
    for (const each of [view, moved]) await act(async () => root.render(createElement(Probe, { view: each })))
    const [before, after] = [seen[0]!, seen.at(-1)!]
    expect(after[0]).toBe(moved)
    expect(after[1]).toBe(before[1])
  })
})
