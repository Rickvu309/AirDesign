import * as z from "zod/v4"

import { modelTool } from "./model-tool.js"

const input = z.strictObject({
  question: z.string().trim().min(1).max(240),
  options: z.array(z.string().trim().min(1).max(80)).min(2).max(4),
})

export const airaAskTool = modelTool(
  "airdesign_ask",
  "Pause and ask the person one consequential question. Give two to four short, distinct answers. The interface also lets the person answer in their own words or delegate the decision to you. Call this tool by itself, at most once per request.",
  () => {
    const { $schema: _schema, ...inputSchema } = z.toJSONSchema(input, { io: "input" })
    return inputSchema
  },
)

export function readAiraQuestion(raw: unknown) {
  const parsed = input.safeParse(raw)
  if (!parsed.success) return undefined
  const options = parsed.data.options.map((option) => option.toLowerCase())
  if (new Set(options).size !== options.length || options.includes("use your judgment")) return undefined
  return { question: parsed.data.question, options: Object.freeze(parsed.data.options) }
}

export type AiraQuestion = Readonly<NonNullable<ReturnType<typeof readAiraQuestion>>>
