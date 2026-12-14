import { expect, it } from "vitest"
import { formats, styles } from "./index.js"
import { layersOf } from "./testing/layers.js"

const theme = styles.find(({ id }) => id === "house")!.theme
const wide = formats.find(({ name }) => name === "wide")!

const sizesOf = (block: string, prefix: string) =>
  layersOf(block, theme, wide)
    .filter(({ name }) => name.startsWith(prefix))
    .flatMap(({ sizes }) => sizes ?? [])

it("sets git commit IDs at body size on a wide slide", () => {
  const ids = sizesOf("git-graph", "Commit ID: ")
  expect(ids).toHaveLength(12)
  expect(new Set(ids)).toEqual(new Set([28]))
})

it("sets every BPMN event, gateway and pool name at body size on a wide slide", () => {
  const labels = [
    ...sizesOf("bpmn-process", "Step: Cancelled label"),
    ...sizesOf("bpmn-process", "Step: Shipped label"),
    ...sizesOf("bpmn-process", "Step: Card approved? label"),
    ...sizesOf("bpmn-process", "Pool: Store participant"),
  ]
  expect(labels).toHaveLength(4)
  expect(new Set(labels)).toEqual(new Set([28]))
})

it("sets state transition events at body size on a wide slide", () => {
  const labels = sizesOf("state-machine", "Transition label: ")
  expect(labels.length).toBeGreaterThan(4)
  expect(new Set(labels)).toEqual(new Set([28]))
})

it("grows entity fields to body size when four entities fit one wide row", () => {
  const fields = sizesOf("entity-relationship", "Field name: ")
  expect(fields.length).toBeGreaterThan(10)
  expect(new Set(fields)).toEqual(new Set([32]))
})

it("never stacks two commit IDs in the gap between two commits of one column", () => {
  const layers = layersOf("git-graph", theme, wide)
  const centre = ({ box }: { readonly box: { x: number; y: number; w: number; h: number } }) => ({
    x: Math.round(box.x + box.w / 2),
    y: box.y + box.h / 2,
  })
  const commits = layers.filter(({ name }) => /^Commit: [0-9a-f]+$/u.test(name)).map(centre)
  const ids = layers.filter(({ name }) => name.startsWith("Commit ID: ")).map(centre)
  const shared = commits.flatMap((upper) =>
    commits
      .filter((lower) => lower.x === upper.x && lower.y > upper.y)
      .filter(
        (lower) =>
          !commits.some((between) => between.x === upper.x && between.y > upper.y && between.y < lower.y) &&
          ids.filter((id) => Math.abs(id.x - upper.x) < 2 && id.y > upper.y && id.y < lower.y).length > 1,
      ),
  )
  expect(commits).toHaveLength(12)
  expect(shared).toEqual([])
})
