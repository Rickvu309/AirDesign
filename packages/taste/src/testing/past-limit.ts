import { notesOf } from "../tree/index.js"
import { drawn } from "./drawn-chart.js"

export function pastLimit(name: string, props: object) {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn(name, props)))
  return { notes: notes.map(({ field, code, note }) => `${field} ${code}: ${note}`), problems: chart!.problems() }
}
