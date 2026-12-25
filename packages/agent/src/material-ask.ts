import { told } from "./answer.js"

const mostShown = 24
const usuallyShown = 8

const refusal = (field: string, note: string) =>
  told(false, {
    ok: false,
    refusal: "field",
    field,
    note: `field ${field}. ${note}`,
  })

export function materialAsk(
  asked: Readonly<Record<string, unknown>>,
  hint: string,
  usual = usuallyShown,
): { readonly query: string; readonly count: number } | { readonly refused: ReturnType<typeof refusal> } {
  const { query, count = usual } = asked
  if (typeof query !== "string" || query.trim() === "") return { refused: refusal("query", hint) }
  if (typeof count !== "number" || !Number.isInteger(count) || count < 1 || count > mostShown)
    return {
      refused: refusal("count", `Give a whole number from 1 to ${String(mostShown)}.`),
    }
  return { query, count }
}
