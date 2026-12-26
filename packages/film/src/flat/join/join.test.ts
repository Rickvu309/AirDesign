import { applyMatrix } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { type Join, joinedAt } from "./join.js"

const size = { w: 1600, h: 900 }
const card = { area: { x: 1000, y: 500, w: 200, h: 60 }, radius: 30, reach: 0 }
const joins: readonly Join[] = [
  { how: "fade" },
  { how: "push", side: "left" },
  { how: "wipe", side: "right" },
  { how: "wipe", side: "top", card },
  { how: "grow", card },
  { how: "through", card },
  { how: "back", card },
]
const times = [0.1, 0.3, 0.5, 0.7, 0.9]

const onTop = (join: Join, x: number, y: number, time: number) => {
  const [under, over] = joinedAt(join, size, time).laid
  const area = over.clip?.area
  const cut = area !== undefined && (x < area.x || x > area.x + area.w || y < area.y || y > area.y + area.h)
  const [a, b] = [applyMatrix(over.matrix, { x: 0, y: 0 }), applyMatrix(over.matrix, { x: size.w, y: size.h })]
  return cut || x < a.x || x > b.x || y < a.y || y > b.y ? under.shot : over.shot
}

describe("a join between two flat shots", () => {
  it("shows the whole of the first shot when it starts and the whole of the second when it ends", () => {
    for (const join of joins)
      for (const [x, y] of [
        [2, 2],
        [1598, 898],
        [800, 450],
        [2, 898],
      ] as const) {
        expect(onTop(join, x, y, 0), join.how).toBe("before")
        expect(onTop(join, x, y, 1), join.how).toBe("after")
      }
  })

  it("pushes both shots at one speed, with no gap and no overlap", () => {
    for (const time of times) {
      const [before, after] = joinedAt({ how: "push", side: "left" }, size, time).laid
      expect(before.matrix[4]).toBeCloseTo(1600 * time)
      expect(before.matrix[4] - after.matrix[4]).toBeCloseTo(1600)
    }
  })

  it("lets a layer come near, then wipes along its middle, hidden behind it", () => {
    expect(joinedAt({ how: "wipe", side: "right", card }, size, 1e-9).carried).toEqual(
      [1, 0, 0, 1, 0, 0].map((each) => expect.closeTo(each, 6)),
    )
    for (const side of ["left", "right", "top", "bottom"] as const)
      for (const time of [0.5, 0.6, 0.7]) {
        const { laid, carried } = joinedAt({ how: "wipe", side, card }, size, time)
        const { x, y } = applyMatrix(carried!, { x: 1100, y: 530 })
        const { area } = laid[1].clip!
        const edge = { left: area.x + area.w, right: area.x, top: area.y + area.h, bottom: area.y }[side]
        const level = side === "left" || side === "right"
        expect(carried![0] * (level ? card.area.h : card.area.w)).toBeGreaterThan(level ? 900 : 1600)
        expect(edge).toBeCloseTo(Math.min(Math.max(level ? x : y, 0), level ? 1600 : 900))
      }
  })

  it("grows the next shot out of a layer until the furthest corner is covered", () => {
    const join: Join = { how: "grow", card }
    const first = joinedAt(join, size, 1e-6).laid[1].clip!
    expect(first.area.w).toBeCloseTo(200, 1)
    expect(first.radius).toBeCloseTo(30, 1)
    const last = joinedAt(join, size, 1 - 1e-9).laid[1].clip!
    const middle = [last.area.x + last.area.w / 2, last.area.y + last.area.h / 2] as const
    expect(Math.hypot(middle[0], middle[1])).toBeLessThanOrEqual(last.radius + 1e-3)
  })

  it("goes into a layer, whose place the next shot takes, and comes back the same way", () => {
    for (const time of times) {
      const [outer, inner] = joinedAt({ how: "through", card }, size, time).laid
      const { area } = inner.clip!
      const middle = applyMatrix(outer.matrix, { x: 1100, y: 530 })
      expect(middle.x).toBeCloseTo(area.x + area.w / 2)
      expect(middle.y).toBeCloseTo(area.y + area.h / 2)
      expect(outer.matrix[0] * card.area.h).toBeLessThanOrEqual(area.h + 1e-6)
      const [a, b] = [applyMatrix(inner.matrix, { x: 0, y: 0 }), applyMatrix(inner.matrix, { x: 1600, y: 900 })]
      expect(a.x).toBeLessThanOrEqual(area.x + 1e-6)
      expect(b.y).toBeGreaterThanOrEqual(area.y + area.h - 1e-6)
      const back = joinedAt({ how: "back", card }, size, 1 - time).laid
      expect(back.map(({ matrix }) => matrix)).toEqual(
        [outer.matrix, inner.matrix].map((matrix) => matrix.map((each) => expect.closeTo(each, 6))),
      )
      expect(back.map(({ shot }) => shot)).toEqual(["after", "before"])
    }
  })

  it("leaves no thin edge of the last shot while a soft feel comes to rest", () => {
    for (const join of joins.filter(({ how }) => how === "grow" || how === "through"))
      for (const [x, y] of [
        [1, 1],
        [1599, 1],
        [1, 899],
        [1599, 899],
      ] as const)
        expect(onTop(join, x, y, 0.98), join.how).toBe("after")
  })

  it("keeps the outer shot over the full screen when it goes through a tall layer", () => {
    const phone = { area: { x: 1300, y: -200, w: 300, h: 1300 }, radius: 40, reach: 0 }
    for (const time of times) {
      const [a, , , , x, y] = joinedAt({ how: "through", card: phone }, size, time).laid[0].matrix
      const covered = [a >= 1, x <= 0, y <= 0, x + size.w * a >= size.w - 1e-6, y + size.h * a >= size.h - 1e-6]
      expect(covered, String(time)).toEqual([true, true, true, true, true])
    }
  })
})
