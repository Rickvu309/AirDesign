import { type Text, type TextStyleName, textFromMarkdown } from "@airdesign/doom"
import { counts } from "../tree/index.js"

const { kept } = counts({ kept: 4_096 })
const parsed = new Map<string, Text>()

export function labelText(text: string, style: TextStyleName, size: number | undefined): Text {
  const key = JSON.stringify([text, style, size ?? null])
  const known = parsed.get(key)
  if (known !== undefined) return known
  const plain = textFromMarkdown(text, style)
  const made =
    size === undefined
      ? plain
      : {
          ...plain,
          spans: (plain.spans.length === 0 ? [{ end: plain.chars.length }] : plain.spans).map((span) => ({
            ...span,
            size,
          })),
        }
  if (parsed.size >= kept) parsed.clear()
  parsed.set(key, made)
  return made
}
