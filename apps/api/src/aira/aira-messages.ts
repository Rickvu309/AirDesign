import type { ModelMessage } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"

const airaWords = {
  deck: "",
  page: ' The person knows it as a page file: call it a "file" and its parts "pages", never a "deck" or "slides", in every word they read, such as your answers, step summaries, questions, the plan and page names. A summary reads "Add the pricing page". The tools still say deck and slide.',
  motion:
    ' The person knows it as a film: call it a "film" and its parts "shots", never a "deck" or "slides", in every word they read, such as your answers, step summaries, questions, the plan and shot names. The tools still say deck and slide.',
} as const satisfies Readonly<Record<Product, string>>

export function airaMessages(
  deck: string,
  product: Product,
  messages: readonly ModelMessage[],
): readonly ModelMessage[] {
  const [first, ...rest] = messages
  if (first?.role !== "user") return messages
  const named = { type: "text" as const, text: `The deck for this conversation is ${deck}.${airaWords[product]}` }
  const content =
    typeof first.content === "string"
      ? [named, { type: "text" as const, text: first.content }]
      : [named, ...first.content]
  return [{ role: "user", content }, ...rest]
}
