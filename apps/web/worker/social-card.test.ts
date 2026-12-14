import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

const studioHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8")
const siteCard = readFileSync(new URL("../../site/public/og-image.png", import.meta.url))

it("declares Open Graph and Twitter social card tags on studio for share links", () => {
  expect(studioHtml).toContain('<meta property="og:title" content="AirDesign" />')
  expect(studioHtml).toContain('<meta property="og:image" content="https://airdesign.app/og-image.png" />')
  expect(studioHtml).toContain('<meta property="og:image:secure_url" content="https://airdesign.app/og-image.png" />')
  expect(studioHtml).toContain('<meta property="og:image:type" content="image/png" />')
  expect(studioHtml).toContain('<meta property="og:image:width" content="1200" />')
  expect(studioHtml).toContain('<meta property="og:image:height" content="630" />')
  expect(studioHtml).toContain('<meta name="twitter:card" content="summary_large_image" />')
  expect(studioHtml).toContain('<meta name="twitter:image" content="https://airdesign.app/og-image.png" />')
  expect(siteCard.readUInt32BE(16)).toBe(1200)
  expect(siteCard.readUInt32BE(20)).toBe(630)
  expect(siteCard.length).toBeLessThanOrEqual(300_000)
})
