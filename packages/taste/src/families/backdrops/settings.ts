import type { Camera } from "./camera.js"
import type { Kind } from "./marks.js"
import presets from "./settings.json" with { type: "json" }

type Sent = Readonly<Record<string, unknown>> & { readonly kind: Kind }
export type Setting = { readonly camera: Camera; readonly ground: number; readonly objects: readonly Sent[] }

type Stored = {
  readonly camera: readonly number[]
  readonly ground?: number
  readonly objects: readonly (readonly unknown[])[]
}

export const cameraFrom = ([x, y, height, turn, tilt, lens]: readonly number[]): Camera => ({
  at: [x!, y!],
  height: height!,
  turn: turn!,
  tilt: tilt!,
  lens: lens!,
})

const settingOf = ({ camera, ground, objects }: Stored): Setting => ({
  camera: cameraFrom(camera),
  ground: ground ?? 0,
  objects: objects.map(([kind, name, at, size, more]) => ({
    kind: kind as Kind,
    name,
    at,
    size,
    ...(more as Readonly<Record<string, unknown>> | undefined),
  })),
})

const stored: Readonly<Record<keyof typeof presets, Stored>> = presets
export type SettingName = keyof typeof presets | "none"
export const settingNames = [...(Object.keys(presets) as (keyof typeof presets)[]), "none"] as const
export const settingFor = (name: keyof typeof presets) => settingOf(stored[name])
