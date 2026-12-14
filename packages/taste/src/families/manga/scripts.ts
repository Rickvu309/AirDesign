type ScriptName = "fire" | "rain" | "gate" | "shadow" | "dusk" | "day"

const scriptOf = (name: ScriptName) =>
  ({
    base: `{color.script.${name}.base}`,
    accent: `{color.script.${name}.accent}`,
    shadow: `{color.script.${name}.shadow}`,
    rim: `{color.script.${name}.rim}`,
    skyTop: `{color.script.${name}.skyTop}`,
    skyBottom: `{color.script.${name}.skyBottom}`,
  }) as const

export const scripts: Readonly<Record<ScriptName, ReturnType<typeof scriptOf>>> = {
  fire: scriptOf("fire"),
  rain: scriptOf("rain"),
  gate: scriptOf("gate"),
  shadow: scriptOf("shadow"),
  dusk: scriptOf("dusk"),
  day: scriptOf("day"),
}

export const trueInk = { black: "{color.script.black}", white: "{color.script.white}" } as const
