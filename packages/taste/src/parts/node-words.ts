export const tones = ["quiet", "light"] as const

export function nodeWords({ text, context, detail }: { text: string; context: string; detail: readonly string[] }) {
  return [context, `**${text}**`, ...detail].filter((each) => each !== "").join("\n")
}
