import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { number, place } from "./scene.js"
import { exact, fail, isRecord } from "./scene-read.js"
import { radiansPer, unit } from "./mesh-math.js"

const rgb = counts({ radix: 16, max: 255, gamma: 2.2, green: 3, blue: 5 })

export function colorOf(hex: unknown, name: string, material = true): Point {
  if (typeof hex !== "string" || !/^#[a-f\d]{6}$/i.test(hex))
    return fail(
      "studio",
      name + (material ? " needs a finish or a six-digit hex color" : " needs a six-digit hex color"),
    )
  const linear = (start: number) => (parseInt(hex.slice(start, start + 2), rgb.radix) / rgb.max) ** rgb.gamma
  return [linear(1), linear(rgb.green), linear(rgb.blue)]
}

const limits = counts({ lights: 4, intensity: 8, minimumSize: 0.01 })
const intensity = number(0, limits.intensity)
const size = number(limits.minimumSize, 1)

function readLight(raw: unknown, index: number) {
  const name = "environment light " + String(index + 1)
  if (!isRecord(raw)) return fail("studio", name + " needs direction, color, intensity and size")
  exact(
    raw,
    "studio",
    ["direction", "color", "intensity", "size"],
    name + " takes direction, color, intensity and size",
  )
  const direction = place(raw.direction, name + " direction")
  if (Math.hypot(...direction) < Number.EPSILON) return fail("studio", name + " direction must point toward the source")
  return {
    direction: unit(direction),
    color: colorOf(raw.color, name + " color", false),
    intensity: intensity(raw.intensity, name + " intensity"),
    size: size(raw.size, name + " size"),
  }
}

export function readEnvironment(raw: unknown = {}, light: Point) {
  if (!isRecord(raw)) return fail("studio", "environment is an object with preset, intensity, rotation and lights")
  exact(
    raw,
    "studio",
    ["preset", "intensity", "rotation", "lights"],
    "environment takes preset, intensity, rotation and lights",
  )
  const preset = raw.preset === undefined ? "softbox" : raw.preset
  if (preset !== "softbox" && preset !== "dark" && preset !== "daylight" && preset !== "technical")
    return fail("studio", "environment preset is softbox, dark, daylight or technical")
  const lights = raw.lights === undefined ? [] : raw.lights
  if (!Array.isArray(lights) || lights.length > limits.lights)
    return fail("studio", "environment lights is a list of up to 4 lights")
  const rotation =
    raw.rotation === undefined
      ? 0
      : number(-figureFacts.azimuthLimit, figureFacts.azimuthLimit)(raw.rotation, "environment rotation")
  const turn = rotation * radiansPer
  const sin = Math.sin(turn),
    cos = Math.cos(turn)
  const [x, y, z] = unit(light)
  return {
    key: [cos * x + sin * z, y, cos * z - sin * x] as Point,
    preset,
    sin,
    cos,
    intensity: raw.intensity === undefined ? 1 : intensity(raw.intensity, "environment intensity"),
    lights: Array.from(lights, readLight),
  } as const
}
