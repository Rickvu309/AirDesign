import { settings, type Setting, type SettingName } from "./settings-table.js"

export type Environment = Readonly<Record<string, string | undefined>>

export type StartRefusal = { readonly refusal: string }

function described(name: SettingName): Setting {
  const found: Setting | undefined = settings.find((each) => each.name === name)
  if (found === undefined) throw new Error(name)
  return found
}

export function refusal(name: SettingName, problem: string, fix?: string): StartRefusal {
  const { shape, example } = described(name)
  return { refusal: `${name} ${problem}: ${fix ?? `set it to ${shape}, such as ${example}`}.` }
}

export function value(env: Environment, name: SettingName): string | undefined {
  const text = env[name]
  return text === undefined || text.length === 0 ? undefined : text
}

export function urlOf(text: string): URL | undefined {
  try {
    return new URL(text)
  } catch {
    return undefined
  }
}

export function together<const Names extends readonly SettingName[]>(
  env: Environment,
  names: Names,
): { readonly values: { readonly [K in keyof Names]: string } } | StartRefusal | undefined {
  const values = names.map((name) => value(env, name))
  if (values.every((each) => each === undefined)) return undefined
  const missing = names.find((name) => value(env, name) === undefined)
  if (missing !== undefined) {
    const given = names.filter((name) => value(env, name) !== undefined)
    return refusal(missing, `is missing while ${given.join(" and ")} is set`)
  }
  return { values: values as { readonly [K in keyof Names]: string } }
}
