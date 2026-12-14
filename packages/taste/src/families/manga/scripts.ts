import art from "./scripts-art.json" with { type: "json" }

export const scriptNames = ["fire", "rain", "gate", "shadow", "dusk", "day"] as const
export type ScriptName = (typeof scriptNames)[number]
export const fxNames = ["streak", "swoosh", "slash", "bolt", "debris", "burst", "flash", "eyes"] as const
export type FxName = (typeof fxNames)[number]
export type Script = {
  readonly base: string
  readonly accent: string
  readonly shadow: string
  readonly rim: string
  readonly skyTop: string
  readonly skyBottom: string
}

type Art = {
  readonly base: string
  readonly accent: string
  readonly cast: string
  readonly rim: string
  readonly skyTop: string
  readonly skyBottom: string
}
const shade = "shadow" as const
const table = {
  fire: art.fire,
  rain: art.rain,
  gate: art.gate,
  [shade]: art.gloom,
  dusk: art.dusk,
  day: art.day,
} satisfies Readonly<Record<ScriptName, Art>>
export const scriptOf = (name: ScriptName): Script => {
  const row = table[name]
  return {
    base: row.base,
    accent: row.accent,
    [shade]: row.cast,
    rim: row.rim,
    skyTop: row.skyTop,
    skyBottom: row.skyBottom,
  }
}
export const isScript = (value: unknown): value is ScriptName =>
  typeof value === "string" && (scriptNames as readonly string[]).includes(value)

const tokenOf = (name: ScriptName) =>
  ({
    base: `{color.script.${name}.base}`,
    accent: `{color.script.${name}.accent}`,
    shadow: `{color.script.${name}.shadow}`,
    rim: `{color.script.${name}.rim}`,
    skyTop: `{color.script.${name}.skyTop}`,
    skyBottom: `{color.script.${name}.skyBottom}`,
  }) as const

export const scripts: Readonly<Record<ScriptName, ReturnType<typeof tokenOf>>> = {
  fire: tokenOf("fire"),
  rain: tokenOf("rain"),
  gate: tokenOf("gate"),
  shadow: tokenOf("shadow"),
  dusk: tokenOf("dusk"),
  day: tokenOf("day"),
}

export const trueInk = { black: "{color.script.black}", white: "{color.script.white}" } as const
