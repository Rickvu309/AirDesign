import { expect, it } from "vitest"
import { notedDraw } from "../../../testing/noted-draw.js"

const some = (count: number, name: string) => Array.from({ length: count }, (_, at) => `${name} ${String(at + 1)}`)
const clustered = (access: number, partitions: number, storage: number, size: string) => ({
  size,
  title: "",
  path: [],
  access: ["Login node", "Slurm controller", ...some(access - 2, "Mover")].map((name, at) => ({
    name,
    type: ["Access", "Scheduler"][at] ?? "Data mover",
    technology: "",
    does: "Does work",
  })),
  partitions: some(partitions, "part").map((name, at) => ({
    name,
    nodes: "16",
    technology: `kind${String(at)}`,
    does: "Runs jobs",
  })),
  storage: some(storage, "Store").map((name) => ({ name, type: "File system", technology: "", does: "Shared" })),
})

it("notes a larger cluster than reads well, draws it on the poster and refuses what cannot fit", () => {
  expect(notedDraw("hpc-cluster", {}).notes).toEqual([])
  const slide = notedDraw("hpc-cluster", clustered(2, 6, 1, "slide"))
  expect(slide.notes).toEqual([
    { field: "partitions", code: "block-count", note: expect.stringContaining("Use size auto or poster") },
  ])
  expect(slide.refused).toMatch(/^box: .*px of width/)
  for (const [access, partitions, field] of [
    [5, 3, "access"],
    [2, 8, "partitions"],
  ] as const) {
    const poster = notedDraw("hpc-cluster", clustered(access, partitions, 1, "poster"))
    expect(poster).toMatchObject({ refused: undefined, problems: [] })
    expect(poster.notes).toEqual([{ field, code: "block-count", note: expect.stringContaining("a poster") }])
  }
})

it("notes pods and rack slots, and refuses a cluster with no scheduler or node count", () => {
  const base = clustered(2, 2, 1, "slide")
  const worded = notedDraw("hpc-cluster", {
    ...base,
    partitions: base.partitions.map((each, at) => ({ ...each, does: at === 0 ? "Runs pods" : "In slot 4" })),
  })
  expect(worded).toMatchObject({ refused: undefined, problems: [] })
  expect(worded.notes.map(({ code }) => code)).toEqual(["block-form", "block-form"])
  for (const [props, said] of [
    [
      { access: base.access.map((each) => ({ ...each, name: `${each.name} login`, type: "Access" })).slice(0, 1) },
      "2 to 4",
    ],
    [{ partitions: base.partitions.map((each) => ({ ...each, nodes: "many" })) }, "node count"],
  ] as const)
    expect(notedDraw("hpc-cluster", { ...base, ...props }).refused).toContain(said)
})
