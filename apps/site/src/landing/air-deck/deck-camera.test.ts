import { expect, it } from "vitest"
import { deckCamera, slidePlace } from "./deck-camera"

const computer = { width: 1440, height: 900 }
const phone = { width: 390, height: 844 }

function numbersIn(transform: string): number[] {
  return [...transform.matchAll(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g)].map(Number)
}

function boxOf(view: typeof computer, index: number) {
  const [left = 0, top = 0, turn = 0, scale = 1, x = 0, y = 0] = numbersIn(deckCamera(view, 1))
  const [slideX = 0, slideY = 0, , slideScale = 1] = numbersIn(slidePlace(view, index, 1).transform)
  expect(turn).toBeCloseTo(0, 9)
  return {
    left: left + scale * (slideX + x),
    top: top + scale * (slideY + y),
    right: left + scale * (slideX + x + 1200 * slideScale),
    bottom: top + scale * (slideY + y + 675 * slideScale),
  }
}

for (const [name, view] of Object.entries({ computer, phone })) {
  it(`ends with all nine slides on a ${name} screen and none on top of another`, () => {
    const boxes = Array.from({ length: 9 }, (_, index) => boxOf(view, index))
    for (const box of boxes) {
      expect(box.left).toBeGreaterThanOrEqual(0)
      expect(box.top).toBeGreaterThanOrEqual(0)
      expect(box.right).toBeLessThanOrEqual(view.width)
      expect(box.bottom).toBeLessThanOrEqual(view.height)
    }
    boxes.forEach((box, index) =>
      boxes.slice(index + 1).forEach((other) => {
        const across = Math.min(box.right, other.right) - Math.max(box.left, other.left)
        const down = Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top)
        expect(Math.min(across, down)).toBeLessThanOrEqual(0)
      }),
    )
  })
}

it("keeps the other slides out of sight until the camera pulls back", () => {
  const shownAt = (progress: number) =>
    Array.from({ length: 9 }, (_, index) => slidePlace(computer, index, progress).shown).filter(Boolean).length
  expect(shownAt(0)).toBe(1)
  expect(shownAt(0.6)).toBe(1)
  expect(shownAt(1)).toBe(9)
})
