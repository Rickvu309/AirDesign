import type * as doom from "@airdesign/doom"
import { sampleDeck } from "@/samples/sample-slides"

function scrubbedEdit(): doom.Edit {
  const replacements: Readonly<Record<string, string>> = {
    "Annual strategy review": "Strategy Growth Template",
    "Annual strategy review 2026": "Quarterly Strategy 2026",
    "Scaling profitable growth across three markets": "Scaling growth across core customer segments",
    "Where we invest, what we stop, and how we will measure it":
      "Key priorities, resource focus, and quarterly milestones",
    "Revenue grew 12% while gross margin held at 31%": "Core revenue rose 18% while margin held at 34%",
    "$4.2M": "$2.4M",
    "31%": "34%",
    "218": "140",
    "2.1%": "1.8%",
    "Source: Company finance, fiscal years 2024 and 2025": "Source: Sample internal dataset",
  }
  const writes = sampleDeck.edit.writes.map((write): doom.Write => {
    if (write.prop === "name" && typeof write.value === "string") {
      const next = replacements[write.value]
      return next === undefined ? write : { ...write, value: next }
    }
    if (write.prop === "text" && typeof write.value === "object" && write.value !== null && "chars" in write.value) {
      const text = write.value as doom.Text
      const next =
        replacements[text.chars] ??
        (text.chars.startsWith("Board of Directors") ? "Leadership Team, Q1 2026" : undefined)
      if (next === undefined) return write
      const firstSpan = text.spans[0]
      const spans: readonly doom.Span[] = firstSpan === undefined ? [] : [{ ...firstSpan, end: next.length }]
      return { ...write, value: { ...text, chars: next, spans } }
    }
    return write
  })
  return { ...sampleDeck.edit, writes }
}

export const scrubbedTemplateEdit: doom.Edit = scrubbedEdit()
