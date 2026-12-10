import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")

it("shows Aira reading only a kind of file Aira accepts", () => {
  const accepted = /attachmentAccept = "([^"]+)"/
    .exec(read("../../../web/src/aira/aira-attachments.ts"))?.[1]
    ?.split(",")
  const shown = [...read("./product-demo/editor-demo-art.html").matchAll(/>[^<>]*?(\.[a-z]{2,5})</g)].map(
    (match) => match[1],
  )
  expect(shown.length).toBeGreaterThan(0)
  for (const extension of shown) expect(accepted).toContain(extension)
})

it("offers no PowerPoint import, which the app does not have", () => {
  const page = ["./hero/hero-section.astro", "./product-demo/editor-demo-art.html"].map(read).join("\n")
  expect(page).not.toMatch(/import a powerpoint|\.pptx?\b/i)
})
