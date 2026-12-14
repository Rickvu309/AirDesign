import { bytesOf, limits } from "@airdesign/doom"

import type { ZonePart } from "../zones/index.js"

type Refuse = (field: string, note: string) => never
type Words = { readonly name: string; readonly role: string; readonly technology: string }

export const final = new WeakSet<object>()

const counted = (count: number) => count.toLocaleString("en-US")

export function refuseOverlong(parts: readonly ZonePart[], said: ReadonlyMap<string, Words>, refuse: Refuse) {
  parts.forEach((part, index) => {
    const words = said.get(part.name.trim())
    if (words === undefined) return
    for (const line of [words.name, words.role, words.technology]) {
      const over = bytesOf(line) - limits.valueBytes
      if (over <= 0) continue
      const folded = line.toLowerCase()
      const [key, text] =
        Object.entries(part)
          .filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].trim() !== "")
          .filter(([, value]) => folded.includes(value.trim().toLowerCase()))
          .toSorted(([, left], [, right]) => bytesOf(right) - bytesOf(left))[0] ?? []
      if (key === undefined || text === undefined) continue
      const path = `elements[${String(index)}].${key}`
      try {
        refuse(
          path,
          `${path} is ${counted(bytesOf(text))} bytes, more than the label it goes in holds; keep it to ${counted(Math.max(0, bytesOf(text) - over))} bytes or fewer.`,
        )
      } catch (error) {
        if (error instanceof Error) final.add(error)
        throw error
      }
    }
  })
}
