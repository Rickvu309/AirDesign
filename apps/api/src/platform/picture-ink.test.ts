import sharp from "sharp"
import { expect, it } from "vitest"

import { art } from "./testing/logo-color-art.js"
import { inkColor } from "./picture-ink.js"

const svg = (body: string) =>
  new TextEncoder().encode(
    `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80" viewBox="0 0 240 80">${body}</svg>`,
  )

it("reads a logo's brand colour from its own pixels, in SVG and raster", async () => {
  expect(
    await inkColor(
      svg(
        `<rect width="160" height="80" fill="${art.caterpillar}"/><rect x="170" width="60" height="80" fill="${art.ink}"/>`,
      ),
      "test@example.com",
    ),
  ).toBe(art.caterpillar)
  const png = await sharp({ create: { width: 120, height: 60, channels: 4, background: art.stripeOpaque } })
    .png()
    .toBuffer()
  expect(await inkColor(new Uint8Array(png), "test@example.com")).toBe(art.stripe)
})

it("finds no brand colour in a black wordmark", async () => {
  expect(
    await inkColor(svg(`<rect width="240" height="80" fill="${art.wordmark}"/>`), "test@example.com"),
  ).toBeUndefined()
})
