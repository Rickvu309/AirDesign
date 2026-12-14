import { BlockPropertyError, counts } from "../../tree/index.js"
import { figureCaps } from "./facts.js"
import { checkBooleanWork, isBoolean } from "./solids/index.js"
import { buildBoolean } from "./mesh-cut-bevel.js"
import { edgeMode, withEdgeMode } from "./mesh-default-edge.js"
import { triangulate, type Vertex } from "./mesh.js"
import { machined } from "./mesh-machine.js"
import { isSculpt, sculpt } from "./mesh-sculpt.js"
import { fail } from "./scene-read.js"
import { waitsForStored } from "./stored-mesh.js"

export const meshBudget = counts({
  triangles: 120_000,
  bytes: 65_536,
  first: 256,
  vertex: 6,
  triangle: 18,
  nx: 3,
  ny: 4,
  nz: 5,
})
const entries = new Map<string, { mesh: Float64Array; work: number }>()
let triangles = 0,
  bytes = 0

function keyOf(shape: unknown): string | undefined {
  let plain = true
  try {
    const key = JSON.stringify(
      shape,
      function (this: Readonly<Record<string, unknown>>, field: string, value: unknown) {
        if (!Object.is(this[field], value)) plain = false
        else if (typeof value === "number") plain &&= Number.isFinite(value) && !Object.is(value, -0)
        else if (typeof value === "object" && value !== null) {
          const proto: unknown = Object.getPrototypeOf(value)
          plain &&= Array.isArray(value) || proto === Object.prototype || proto === null
        } else plain &&= typeof value === "string" || typeof value === "boolean" || value === null
        return plain ? value : null
      },
    )
    return plain && typeof key === "string" && key.length <= meshBudget.bytes ? key : undefined
  } catch {
    return undefined
  }
}

function full(): never {
  return fail("parts", "a studio scene holds 120,000 triangles. Reduce resolution, segments or repeat count")
}

export function trianglesOf(shape: unknown, room: number, phase = 0, budget = { used: 0 }): Float64Array {
  const json = keyOf(shape)
  const kept = json === undefined || waitsForStored(json) ? undefined : json
  const key =
    kept === undefined
      ? undefined
      : !phase
        ? `${edgeMode()}:${String(room)}:${kept}`
        : `${edgeMode()}:${String(room)}:${String(phase)}:${kept}`
  const found = key === undefined ? undefined : entries.get(key)
  const limit = room * meshBudget.triangle
  if (found) {
    budget.used += found.work
    checkBooleanWork(budget.used)
    return found.mesh.length <= limit ? found.mesh : full()
  }
  let record = new Float64Array(Math.min(meshBudget.first, room) * meshBudget.triangle)
  let used = 0
  const write = ({ p, n }: Vertex) => {
    record[used++] = p[0]
    record[used++] = p[1]
    record[used++] = p[2]
    record[used++] = n[0]
    record[used++] = n[1]
    record[used++] = n[2]
  }
  const emit: Parameters<typeof triangulate>[1] = (a, b, c) => {
    if (used === limit) full()
    if (used === record.length) {
      const grown = new Float64Array(Math.min(limit, used * 2))
      grown.set(record)
      record = grown
    }
    write(a)
    write(b)
    write(c)
  }
  const draw = (part: unknown, each: typeof emit) =>
    isSculpt(part)
      ? sculpt(part, each)
      : (machined(part, phase) ?? ((raw, out) => triangulate(raw, out, room)))(part, each)
  let work = 0
  if (isBoolean(shape)) {
    const built = buildBoolean(shape, room, draw, budget.used)
    for (const [a, b, c] of built.triangles) emit(a, b, c)
    work = built.work
    budget.used += work
  } else {
    try {
      draw(shape, emit)
    } catch (error) {
      if (!(error instanceof BlockPropertyError) || !/120,000 triangles/.test(error.message)) throw error
      used = 0
      withEdgeMode("sharp", () => draw(shape, emit))
    }
  }
  const result = used === record.length ? record : record.slice(0, used)
  if (key !== undefined) {
    const count = used / meshBudget.triangle
    if (
      bytes + key.length > meshBudget.bytes ||
      triangles + count > meshBudget.triangles ||
      entries.size >= figureCaps.parts
    ) {
      entries.clear()
      triangles = 0
      bytes = 0
    }
    entries.set(key, { mesh: result, work })
    triangles += count
    bytes += key.length
  }
  return result
}
