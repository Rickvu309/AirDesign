import { expect, it } from "vitest"
import type { Room } from "@/daydream/figures/figure"
import { still } from "@/daydream/space/spring"
import { poseOf, type Body } from "@/daydream/space/body"
import { ringFor, seatsFor, type Size, type Stop } from "@/daydream/space/ring"

type Page = { readonly name: string; readonly stage: Size; readonly box: Room; readonly headline: Room }

const room = (x: number, y: number, width: number, height: number): Room => ({ x, y, width, height })
const pages: readonly Page[] = [
  {
    name: "1024x640",
    stage: { width: 784, height: 640 },
    box: room(80, 256, 624, 210),
    headline: room(143, 110, 498, 110),
  },
  {
    name: "1280x720",
    stage: { width: 1040, height: 720 },
    box: room(160, 313, 720, 176),
    headline: room(271, 167, 498, 110),
  },
  {
    name: "1440x900",
    stage: { width: 1200, height: 900 },
    box: room(240, 403, 720, 176),
    headline: room(351, 257, 498, 110),
  },
  {
    name: "1920x1080",
    stage: { width: 1680, height: 1080 },
    box: room(480, 493, 720, 176),
    headline: room(591, 347, 498, 110),
  },
  {
    name: "2560x1300",
    stage: { width: 2320, height: 1300 },
    box: room(800, 603, 720, 176),
    headline: room(911, 457, 498, 110),
  },
].flatMap((page) => [
  page,
  {
    ...page,
    name: `${page.name} under the show's last picture`,
    headline: room(page.stage.width / 2 - 215, page.box.y - 274, 430, 274),
  },
])

const edges = ({ x, y, width }: Stop): Room => ({
  x: x - width / 2,
  y: y - (width * 9) / 32,
  width,
  height: (width * 9) / 16,
})
const meet = (one: Room, other: Room): boolean =>
  one.x < other.x + other.width &&
  other.x < one.x + one.width &&
  one.y < other.y + other.height &&
  other.y < one.y + one.height

it.each(pages)(
  "shows slides nearly whole and clear of the prompt and the headline at $name",
  ({ stage, box, headline }) => {
    const { stops, homes } = ringFor(stage, { box, headline })
    expect(homes.length).toBeGreaterThan(1)
    for (const home of homes) {
      const { x, y, width, height } = edges(stops[home]!)
      const seen = Math.min(stage.width, x + width) - Math.max(0, x)
      const tall = Math.min(stage.height, y + height) - Math.max(0, y)
      expect((seen * tall) / (width * height)).toBeGreaterThan(0.66)
      expect(meet(edges(stops[home]!), box)).toBe(false)
      expect(meet(edges(stops[home]!), headline)).toBe(false)
    }
  },
)

const bodyAt = (x: number, y: number, lift = 0): [Body, Stop] => {
  const stop: Stop = { x, y, width: 400, depth: 0, tiltX: 0, tiltY: 0, tiltZ: 0, solid: 1 }
  const off = { x: still(), y: still(), depth: still(), tiltX: still(), tiltY: still(), tiltZ: still() }
  const element = {} as HTMLElement
  return [
    {
      element,
      veil: null,
      seat: still(),
      goal: 0,
      wait: 0,
      shown: 1,
      hovered: false,
      off,
      lift: still(lift),
      pose: undefined,
      drawn: "",
    },
    stop,
  ]
}

it("hides a slide while it passes the headline, unless a hand holds it", () => {
  const headline = room(400, 100, 430, 274)
  expect(poseOf(...bodyAt(600, 240), headline).opacity).toBe(0)
  expect(poseOf(...bodyAt(600, 240, 1), headline).opacity).toBeGreaterThan(0.2)
  expect(poseOf(...bodyAt(150, 240), headline).opacity).toBe(1)
})

it("moves no slide more than three seats along when one more word arrives", () => {
  const { homes } = ringFor(pages[4]!.stage, pages[4]!)
  for (let count = 1; count < homes.length - 1; count += 1) {
    const [before, after] = [seatsFor(count, homes), seatsFor(count + 1, homes)]
    before.forEach((seat, index) => {
      const step = after[index + 1]! - seat
      expect(step).toBeGreaterThanOrEqual(0)
      expect(step).toBeLessThanOrEqual(3)
    })
  }
})
