export const plain = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const boxOf = (value: unknown) =>
  (value ?? { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false }) as Record<string, unknown>

const placeless = ({ x: _x, y: _y, rotation: _rotation, ...rest }: Record<string, unknown>) => rest

const placements: ReadonlySet<string> = new Set(["box.x", "box.y", "box.rotation"])

export const placedOf = (prop: string, value: unknown, elsewhere: boolean): unknown => {
  if (!elsewhere) return value
  if (prop === "box") return placeless(boxOf(value))
  if (prop !== "bound" || !plain(value)) return value
  return Object.fromEntries(Object.entries(value).filter(([field]) => !placements.has(field)))
}
