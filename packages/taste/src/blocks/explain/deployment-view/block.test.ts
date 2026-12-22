import { expect, it } from "vitest"
import { notedDraw } from "../../../testing/noted-draw.js"

const deployed = (count: number, size: string, nested = true) => {
  const some = Array.from({ length: count }, (_, at) => String(at + 1))
  return {
    size,
    path: [],
    hosts: [
      ...(nested ? [{ name: "Region", icon: "", count: "" }] : []),
      ...some.map((at) => ({ name: `Host ${at}`, icon: "", count: "2", ...(nested ? { within: "Region" } : {}) })),
    ],
    instances: some.map((at) => ({
      name: `App ${at}`,
      host: `Host ${at}`,
      type: "Container",
      technology: "Go",
      each: "1",
      does: "Runs app",
    })),
    links: some.slice(1).map((at) => ({ from: `App ${String(Number(at) - 1)}`, to: `App ${at}`, over: "HTTPS" })),
  }
}

it("draws its sample and flat nodes, and notes the nesting", () => {
  expect(notedDraw("deployment-view", {}).notes).toEqual([])
  const flat = notedDraw("deployment-view", deployed(3, "slide", false))
  expect(flat).toMatchObject({ refused: undefined, problems: [] })
  expect(flat.notes).toEqual([{ field: "hosts", code: "block-form", note: expect.stringContaining("within") }])
})

it("notes cluster internals and draws them", () => {
  const base = deployed(2, "slide")
  const pods = notedDraw("deployment-view", {
    ...base,
    instances: base.instances.map((each) => ({ ...each, type: "Pod" })),
  })
  expect(pods).toMatchObject({ refused: undefined, problems: [] })
  expect(pods.notes[0]).toMatchObject({ field: "instances", note: expect.stringContaining("kubernetes-cluster") })
})

it("notes more hosts than a slide reads well with, and refuses the width it lacks", () => {
  const slide = notedDraw("deployment-view", deployed(7, "slide"))
  expect(slide.notes[0]).toMatchObject({ field: "hosts", note: expect.stringContaining("8 nodes are more than the 7") })
  expect(slide.refused).toMatch(/^box: .*px of width/)
})

it("notes more instances than a poster reads well with", () => {
  const poster = notedDraw("deployment-view", deployed(10, "poster"))
  expect(poster.notes[0]).toMatchObject({ field: "instances", note: expect.stringContaining("10 instances") })
  expect(poster.refused).toMatch(/^box: /)
})

it("refuses two environments, a missing host count and an unknown host", () => {
  const base = deployed(2, "slide")
  for (const [props, said] of [
    [{ environment: "Staging and Production" }, "one environment per diagram"],
    [{ ...base, hosts: base.hosts.map((host) => ({ ...host, count: "" })) }, "how many of it run"],
    [{ ...base, hosts: base.hosts.slice(0, 2) }, "is no deployment node"],
  ] as const)
    expect(notedDraw("deployment-view", props).refused).toContain(said)
})
