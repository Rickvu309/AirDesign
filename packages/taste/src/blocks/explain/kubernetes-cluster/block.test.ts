import { expect, it } from "vitest"
import { notedDraw } from "../../../testing/noted-draw.js"

const clustered = (workloads: number, namespaces: number, size: string) => {
  const some = (count: number) => Array.from({ length: count }, (_, at) => String(at + 1))
  return {
    size,
    title: "",
    links: [],
    services: some(namespaces).map((space) => ({
      name: `svc ${space}`,
      namespace: `space ${space}`,
      selector: "app=1",
    })),
    workloads: some(namespaces).flatMap((space) =>
      some(workloads).map((at) => ({
        name: `job ${space}${at}`,
        kind: "Deployment",
        namespace: `space ${space}`,
        pool: "general",
        replicas: "2",
        label: `app=${at}`,
      })),
    ),
  }
}

it("notes a larger cluster than reads well and refuses only what cannot fit", () => {
  expect(notedDraw("kubernetes-cluster", {}).notes).toEqual([])
  const poster = notedDraw("kubernetes-cluster", clustered(1, 3, "poster"))
  expect(poster).toMatchObject({ refused: undefined, problems: [] })
  expect(poster.notes).toEqual([
    { field: "workloads", code: "block-count", note: expect.stringContaining("3 namespaces are more than the 2") },
  ])
  const slide = notedDraw("kubernetes-cluster", clustered(5, 1, "slide"))
  expect(slide.notes[0]).toMatchObject({ field: "workloads", note: expect.stringContaining("5 workloads") })
  expect(slide.refused).toMatch(/^box: .*px of height/)
})

it("notes a control plane that leaves out a role, and refuses a slide with three namespaces", () => {
  const partial = notedDraw("kubernetes-cluster", { ...clustered(1, 1, "slide"), roles: ["API server", "etcd"] })
  expect(partial).toMatchObject({ refused: undefined, problems: [] })
  expect(partial.notes).toEqual([
    { field: "roles", code: "block-form", note: expect.stringContaining("the scheduler") },
  ])
  expect(notedDraw("kubernetes-cluster", clustered(1, 3, "slide")).refused).toContain("a slide takes two node groups")
})
