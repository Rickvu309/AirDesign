import { readFileSync } from "node:fs"
import { readJson } from "./files.mjs"

export const service = readJson(new URL("./fixtures/service-review.json", import.meta.url))
export const footerSlides = [2, 4, 6]
export const briefs = {
  "results-grid": { minSlides: 1, maxSlides: 1, target: { indexes: [1], present: ["$4.2M", "1,280", "2.1%"] } },
  "renewal-title": { minSlides: 1, maxSlides: 1, target: { indexes: [1], present: ["Renewals are ahead of plan"] } },
  "warehouse-review": { long: true, minSlides: 12, maxSlides: 12, title: "Roll out the West pilot in phases" },
  "support-capacity": { long: true, minSlides: 11, maxSlides: 11, title: "Protect the billing SLA through migration" },
  "freight-pitch": { long: true, minSlides: 14, maxSlides: 14, title: "Docklight keeps port pickups on schedule" },
  "energy-pitch": {
    long: true,
    minSlides: 15,
    maxSlides: 15,
    title: "Tidepool gives cold stores control of energy costs",
  },
  "service-restyle": { fixture: true, preserve: true, long: true, minSlides: 12, maxSlides: 12 },
  "service-footer": {
    fixture: true,
    minSlides: 12,
    maxSlides: 12,
    target: { indexes: footerSlides, present: ["Board forecast"], absent: ["Internal forecast"], only: true },
  },
}

export function briefText(id) {
  if (!Object.hasOwn(briefs, id)) throw new Error(`Unknown brief ${id}. Choose from ${Object.keys(briefs).join(", ")}`)
  return readFileSync(new URL(`./briefs/${id}.txt`, import.meta.url), "utf8").trim()
}

export function requirementFor({ minSlides, maxSlides, long = false, target, preserve }, slides) {
  const expected = { minSlides, maxSlides, long }
  if (target !== undefined) {
    const { indexes, ...conditions } = target
    expected.target = { ...conditions, slides: indexes.map((index) => slides[index - 1].id) }
  }
  if (preserve)
    expected.preserve = service.slides.map(({ title, label, value, footer }, index) => ({
      slide: slides[index].id,
      text: [title, label, ...(footer ? [footer] : [])],
      data: [value, String(index + 1).padStart(2, "0")],
    }))
  return expected
}
