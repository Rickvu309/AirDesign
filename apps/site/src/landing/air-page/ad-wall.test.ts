import { expect, it } from "vitest"
import { adCamera, adStepAt, adSteps, campaignAds, sizeAds, wallDrift, type AdLayout, type AdPicture } from "./ad-wall"

const layouts: readonly AdLayout[] = ["wide", "compact"]
const page: AdPicture = { name: "page", x: 0, y: 0, w: 540, h: 675 }

const overlap = (one: AdPicture, other: AdPicture) =>
  Math.min(one.x + one.w, other.x + other.w) > Math.max(one.x, other.x) &&
  Math.min(one.y + one.h, other.y + other.h) > Math.max(one.y, other.y)

for (const layout of layouts) {
  it(`leaves room between every ${layout} ad`, () => {
    const ads = [page, ...sizeAds[layout], ...campaignAds[layout]]
    const touching = ads.flatMap((ad, index) =>
      ads
        .slice(index + 1)
        .filter((other) => overlap(ad, other))
        .map((other) => `${ad.name} and ${other.name}`),
    )
    expect(touching).toEqual([])
  })
}

it("goes through the five steps in order as the page scrolls", () => {
  const steps = Array.from({ length: 101 }, (_, share) => adStepAt(share / 100))
  expect([...new Set(steps)]).toEqual(adSteps.map((_, index) => index))
  expect(steps).toEqual(steps.toSorted((one, other) => one - other))
})

for (const view of [
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1080 },
  { width: 844, height: 390 },
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
]) {
  it(`covers a ${view.width} by ${view.height} screen with the campaign`, () => {
    const layout = view.width < view.height ? "compact" : "wide"
    const [left = 0, top = 0, turn = 0, scale = 1, x = 0, y = 0] = [
      ...adCamera(view, adSteps.indexOf("campaign")).matchAll(/-?\d+(?:\.\d+)?/g),
    ].map(Number)
    const ads = [page, ...sizeAds[layout], ...campaignAds[layout]]
    const angle = (-turn * Math.PI) / 180
    const drifted = [wallDrift(0), wallDrift(1)]
    for (const [cornerX, cornerY] of [
      [0, 0],
      [view.width, 0],
      [0, view.height],
      [view.width, view.height],
    ] as const) {
      const across = (cornerX - left) / scale
      const down = (cornerY - top) / scale
      const nearest = drifted.map((drift) => {
        const atX = across * Math.cos(angle) - down * Math.sin(angle) - x - drift.x
        const atY = across * Math.sin(angle) + down * Math.cos(angle) - y - drift.y
        return Math.min(
          ...ads.map((ad) =>
            Math.hypot(Math.max(ad.x - atX, 0, atX - ad.x - ad.w), Math.max(ad.y - atY, 0, atY - ad.y - ad.h)),
          ),
        )
      })
      expect(Math.max(...nearest), `corner ${cornerX} ${cornerY}`).toBeLessThanOrEqual(40)
    }
  })
}
