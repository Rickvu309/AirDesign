const weights = [
  ["Thin", 100, "hairline"],
  ["ExtraLight", 200, "ultralight"],
  ["Light", 300],
  ["Regular", 400, "normal", "book", "roman"],
  ["Medium", 500],
  ["SemiBold", 600, "demibold", "demi"],
  ["Bold", 700],
  ["ExtraBold", 800, "ultrabold"],
  ["Black", 900, "heavy"],
] as const

function weightOf(said: unknown) {
  const word = String(said).toLowerCase().replace(/[ _-]/g, "")
  return weights.find(([name, ...others]) => [name.toLowerCase(), ...others.map(String)].includes(word))
}

export const weightNumber = (said: string): unknown => weightOf(said)?.[1] ?? (Number(said) || said)

export const weightName = (said: unknown): unknown => weightOf(said)?.[0] ?? said
