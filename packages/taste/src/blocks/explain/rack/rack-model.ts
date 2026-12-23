import { pastMost, counts, type Property, quote } from "../../../tree/index.js"
import { type Device, type Mount, edgeDevices } from "./sample.js"
import { isRecord, isWords, refuser } from "../../../families/services/index.js"

export const most = counts({ units: 42, callouts: 9, devices: 24 })
export const tallest = 60
export const refuse = refuser("rack")
const mounts: readonly Mount[] = ["device", "filler", "reserved"]

const isDevice = (value: unknown): value is Device =>
  isRecord(value) &&
  isWords(value.name) &&
  isWords(value.role) &&
  Number.isInteger(value.start) &&
  Number.isInteger(value.units) &&
  mounts.some((mount) => mount === value.kind) &&
  Object.keys(value).every((field) => ["name", "role", "start", "units", "kind"].includes(field))

export const devices: Property<readonly Device[]> = {
  type: `up to ${String(most.devices)} mounted items, each { name, role, start: lowest unit, units: height in U, kind: device, filler or reserved }`,
  default: edgeDevices,
  accepts: (value): value is readonly Device[] => Array.isArray(value) && value.every(isDevice),
}

const layers = "stacked conceptual bands: use layers"
const cluster = "cluster roles: draw them as a diagram"

export function checkInput(raw: unknown) {
  if (!isRecord(raw)) return
  if (["layers", "bands", "levels", "tiers"].some((field) => Object.hasOwn(raw, field))) refuse("devices", layers)
  if (["nodes", "roles", "partitions", "scheduler", "cluster"].some((field) => Object.hasOwn(raw, field)))
    refuse("devices", cluster)
  if (!Array.isArray(raw.devices)) return
  for (const item of raw.devices) {
    const name = isWords(item) ? item : isRecord(item) && isWords(item.name) ? item.name : "a device"
    if (!isRecord(item) || !Number.isInteger(item.start) || !Number.isInteger(item.units))
      refuse("devices", `give ${name} its start unit and its height in units; for ${layers}`)
    if (item.role === undefined || item.kind === undefined)
      refuse("devices", `give ${name} a role and a kind: device, filler or reserved`)
  }
}

export type Run = { readonly start: number; readonly units: number }

export const spanWords = ({ start, units }: Run) =>
  units === 1 ? `unit ${String(start)}` : `units ${String(start)} to ${String(start + units - 1)}`

export function emptyRuns(height: number, list: readonly Device[]): readonly Run[] {
  const taken = new Set(list.flatMap(({ start, units }) => Array.from({ length: units }, (_, at) => start + at)))
  const runs: Run[] = []
  for (let unit = 1; unit <= height; unit += 1) {
    if (taken.has(unit)) continue
    const last = runs.at(-1)
    if (last !== undefined && last.start + last.units === unit)
      runs[runs.length - 1] = { ...last, units: last.units + 1 }
    else runs.push({ start: unit, units: 1 })
  }
  return runs
}

export function checked(height: number, face: string, list: readonly Device[]) {
  if (face.trim() === "") refuse("face", "name the rack face, such as Front or Rear")
  pastMost("height", height, most.units, {
    things: "units",
    reads: "a slide",
    fix: "Split the rack into two elevations by unit range.",
  })
  pastMost("devices", list.length, most.devices, {
    things: "mounted items",
    reads: "one elevation",
    fix: "Split the rack into two elevations by unit range.",
  })
  if (list.length === 0) refuse("devices", "give at least one device")
  const owner = new Map<number, Device>()
  for (const item of list) {
    const name = item.name.trim()
    if (name === "") refuse("devices", "name every mounted item")
    if (item.kind === "device" && item.role.trim() === "")
      refuse("devices", `give ${name} its role, such as Server 01, so each device can be told apart`)
    if (item.start < 1 || item.units < 1) refuse("devices", `${name} needs a start unit and height of at least 1`)
    if (item.start + item.units - 1 > height)
      refuse(
        "devices",
        `${name} runs to unit ${String(item.start + item.units - 1)}, past the top of a ${String(height)}U rack`,
      )
    for (let unit = item.start; unit < item.start + item.units; unit += 1) {
      const other = owner.get(unit)
      if (other !== undefined)
        refuse(
          "devices",
          `${quote(other.name)} and ${quote(name)} both use unit ${String(unit)}: give each unit one item`,
        )
      owner.set(unit, item)
    }
  }
}

export function spread(wanted: readonly number[], size: number, gap: number, room: number): readonly number[] {
  const tops: number[] = []
  for (const want of wanted) {
    const floor = tops.length === 0 ? 0 : tops.at(-1)! + size + gap
    tops.push(Math.max(floor, Math.min(want - size / 2, room - size)))
  }
  for (let at = tops.length - 1; at >= 0; at -= 1) {
    const ceiling = at === tops.length - 1 ? room - size : tops[at + 1]! - size - gap
    tops[at] = Math.max(0, Math.min(tops[at]!, ceiling))
  }
  return tops
}
