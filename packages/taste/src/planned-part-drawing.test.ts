import { describe, expect, it } from "vitest"

import { kitFor } from "./parts/index.js"

describe("planned connector and annotation parts", () => {
  const kit = kitFor({ name: "Sample" })

  it.each(["straight", "elbow", "curve"])("joins two named nodes without heads on a %s route", (route) => {
    expect(kit.part("connector", { from: "One", to: "Two", direction: "down", route }).props?.geometry).toEqual({
      kind: "line",
      start: { node: "One", site: "b" },
      end: { node: "Two", site: "t" },
      route,
      arrows: ["none", "none"],
    })
  })

  it("draws a filled block arrow in the direction between steps", () => {
    expect(kit.part("flow-arrow", { direction: "down" }).props).toMatchObject({
      geometry: { kind: "preset", name: "downArrow" },
      fills: [{ kind: "solid", color: { var: "text2" } }],
    })
  })

  it("labels the span between two marks at both ends", () => {
    expect(kit.part("difference-arrow", { from: "Actual", to: "Target", label: "8 pp" }).props).toMatchObject({
      geometry: {
        start: { node: "Actual" },
        end: { node: "Target" },
        arrows: ["triangle", "triangle"],
      },
      text: { chars: "8\u00a0pp" },
    })
  })

  it("labels growth along the forward direction of a period", () => {
    expect(kit.part("growth-arrow", { from: "2025", to: "2026", label: "+12%" }).props).toMatchObject({
      geometry: {
        start: { node: "2025" },
        end: { node: "2026" },
        arrows: ["none", "triangle"],
      },
      text: { chars: "+12%" },
    })
  })
})
