import { describe, expect, it } from "vitest"
import { rules } from "../testing/problem-rules.js"
import { block, column, label, measure, plainTheme, spot } from "../testing/doom-fixtures-art.js"
import { type TreeNode, doomFromTree } from "../history/index.js"
import { layoutProblems } from "../findings/index.js"

const filled = { fills: [{ kind: "solid", color: { var: "accent1" } }] }
const faint = { fills: [{ kind: "solid", color: { var: "accent1" }, opacity: 0.5 }] }
const round = { ...filled, radius: 17 }
const blur = { effects: [{ kind: "layerBlur", radius: 60 }] }
const oval = { geometry: { kind: "ellipse" } }

function found(children: readonly TreeNode[]) {
  const grown = doomFromTree({ theme: plainTheme, slides: [{ children }] })
  return { ids: grown.ids, problems: layoutProblems(grown.doom, grown.slides, measure, rules) }
}

const box = (x: number, y: number, w: number, h: number, look: object = {}) => ({ box: spot(x, y, w, h), ...look })
const title = (x: number, y: number) => label("title", "aaaa bbbb", box(x, y, 200, 30))
const photo = (x: number, y: number, w: number, h: number) => block("photo", w, h, box(x, y, w, h, filled))
const shape = (name: string, at: object): TreeNode => ({ type: "shape", name, props: at })
const holder = (props: object, children: readonly TreeNode[]): TreeNode => ({
  type: "frame",
  name: "holder",
  props: { box: spot(500, 300, 400, 400), ...props },
  children,
})

describe("layout problems: what a clip frame or a mask cuts off", () => {
  it("passes words outside a clip frame whose photo is larger than the frame, in front of it or behind", () => {
    const cut = () => holder({ clip: true }, [photo(-450, -100, 1200, 800)])
    expect(found([title(20, 400), cut()]).problems).toEqual([])
    expect(found([cut(), title(20, 400)]).problems).toEqual([])
  })

  it("passes words outside a frame whose mask cuts its photo", () => {
    const mask = shape("mask", box(100, 100, 200, 200, { ...filled, ...oval, mask: true }))
    expect(found([title(20, 400), holder({}, [mask, photo(-450, -100, 1200, 800)])]).problems).toEqual([])
  })

  it("passes words beside a mask on the slide itself, and never names the mask", () => {
    const mask = shape("mask", box(600, 300, 200, 200, { ...filled, mask: true }))
    expect(found([title(100, 400), mask, photo(50, 200, 1200, 800)]).problems).toEqual([])
    const crossed = found([title(550, 400), mask, photo(50, 200, 1200, 800)])
    expect(crossed.problems).toMatchObject([{ code: "overlap", node: crossed.ids.title, with: crossed.ids.photo }])
  })

  it("passes a photo beside a clip frame that cuts off its words", () => {
    const inside = holder({ clip: true }, [label("note", "aaaa bbbb", box(-300, 100, 200, 30))])
    expect(found([photo(250, 350, 200, 200), inside]).problems).toEqual([])
  })

  it("names words the visible part of a clipped or masked photo crosses, where it shows", () => {
    const area = { x: 500, y: 403, w: 49, h: 24 }
    const mask = shape("mask", box(0, 0, 400, 400, { ...filled, mask: true }))
    for (const cut of [
      holder({ clip: true }, [photo(-450, -100, 1200, 800)]),
      holder({}, [mask, photo(-450, -100, 1200, 800)]),
    ]) {
      const { ids, problems } = found([title(450, 400), cut])
      expect(problems).toEqual([{ code: "overlap", node: ids.title, with: ids.holder, area: expect.any(Object) }])
      expect(problems[0]).toMatchObject({ area: { x: area.x, w: area.w } })
    }
  })

  it("still names the words a clip frame's own layout has no room for", () => {
    const { ids, problems } = found([
      holder({ box: spot(500, 300, 200, 40), clip: true, layout: column({}, 50) }, [
        block("space", 200, 60, { box: spot(0, 0, 200, 60) }),
        label("note", "aaaa bbbb", { box: spot(0, 0, 200, 30) }),
      ]),
    ])
    expect(problems).toContainEqual(expect.objectContaining({ code: "overflow", node: ids.holder }))
  })
})

describe("layout problems: words on a solid plate over a photo's edge", () => {
  const picture = () => photo(100, 100, 400, 400)
  const words = () => title(450, 300)

  it.each([
    ["a rect", block("plate", 260, 90, box(430, 270, 260, 90, filled))],
    ["an ellipse", shape("plate", box(400, 220, 300, 190, { ...filled, ...oval }))],
    ["a pill", block("plate", 260, 90, box(430, 270, 260, 90, { ...filled, radius: 45 }))],
  ])("passes words on %s", (_, plate) => {
    expect(found([picture(), plate, words()]).problems).toEqual([])
  })

  it("passes the words of a filled shape", () => {
    expect(found([picture(), label("title", "aaaa bbbb", box(450, 300, 200, 30, filled))]).problems).toEqual([])
  })

  const inner = () => block("plate", 260, 90, box(0, 0, 260, 90, filled))
  const cutPlate = holder({ box: spot(560, 200, 300, 300), clip: true }, [
    block("plate", 400, 90, box(-130, 70, 400, 90, filled)),
  ])
  const maskedPlate = holder({ box: spot(400, 200, 300, 300) }, [
    shape("mask", box(0, 0, 300, 300, { ...filled, ...oval, mask: true })),
    block("plate", 260, 90, box(30, 70, 260, 90, filled)),
  ])

  it.each([
    ["no plate", []],
    ["a half-clear plate", [block("plate", 260, 90, box(430, 270, 260, 90, faint))]],
    [
      "a plate in a faded frame",
      [holder({ box: spot(430, 270, 260, 90), opacity: 0.5 }, [block("plate", 260, 90, box(0, 0, 260, 90, filled))])],
    ],
    [
      "an ellipse that leaves the words' corners bare",
      [shape("plate", box(448, 298, 110, 34, { ...filled, ...oval }))],
    ],
    ["a plate its clip frame cuts away under the words", [cutPlate]],
    ["a plate a mask cuts", [maskedPlate]],
    ["a round badge smaller than the words' corners", [block("plate", 110, 34, box(448, 298, 110, 34, round))]],
    [
      "a plate with one deep corner",
      [block("plate", 200, 200, box(420, 270, 200, 200, { ...filled, radius: [200, 0, 0, 0] }))],
    ],
    ["a blurred plate", [block("plate", 260, 90, box(430, 270, 260, 90, { ...filled, ...blur }))]],
    ["a plate in a blurred frame", [holder({ box: spot(430, 270, 260, 90), ...blur }, [inner()])]],
    [
      "a plate its round clip frame cuts",
      [holder({ box: spot(430, 270, 260, 90), clip: true, radius: 45 }, [inner()])],
    ],
    ["a plate used as a mask", [shape("plate", box(430, 270, 260, 90, { ...filled, mask: true }))]],
  ])("names the words over the photo with %s", (_, between) => {
    const { ids, problems } = found([picture(), ...between, words()])
    expect(problems).toContainEqual(expect.objectContaining({ code: "overlap", node: ids.title, with: ids.photo }))
  })

  it("names words on a plate painted before the photo", () => {
    const { ids, problems } = found([block("plate", 260, 90, box(430, 270, 260, 90, filled)), picture(), words()])
    expect(problems).toEqual([expect.objectContaining({ code: "overlap", node: ids.title, with: ids.photo })])
  })

  it("names the words a plate hides", () => {
    const under = label("under", "cccc dddd", box(440, 280, 200, 30))
    const badge = label("title", "aaaa bbbb", box(450, 300, 200, 30, filled))
    const { ids, problems } = found([under, badge])
    expect(problems).toMatchObject([{ code: "overlap", node: ids.under, with: ids.title }])
  })
})
