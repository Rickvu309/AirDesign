import art from "./scripts-art.json" with { type: "json" }

export const scriptNames = ["fire", "rain", "gate", "shadow", "dusk", "day"] as const
export type ScriptName = (typeof scriptNames)[number]
export type Script = {
  readonly base: string
  readonly accent: string
  readonly shadow: string
  readonly rim: string
  readonly skyTop: string
  readonly skyBottom: string
}

const table = art satisfies Readonly<Record<ScriptName, Script>>
export const scriptOf = (name: ScriptName): Script => table[name]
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
