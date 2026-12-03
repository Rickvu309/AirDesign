import type { Sheet } from "./cards.js"
import type { Filed } from "./verdicts.js"

export const citation = { source: { id: "source", section: "section" }, basis: "standard" } as const
export const images = { neutral: `sha256:${"a".repeat(64)}`, midnight: `sha256:${"b".repeat(64)}` }

export const sheet: Sheet = {
  block: "kpi",
  format: "wide",
  styles: ["neutral", "midnight"],
  definition: "sha256:block",
  checklist: "sha256:rules",
  rules: [
    { ...citation, card: "kpi", id: "kpi-unit", rule: "Does each figure show its unit?" },
    { ...citation, card: "label", id: "label-horizontal", rule: "Is label text horizontal?" },
  ],
  props: {},
}
export const judges = {
  sonnet: { vendor: "anthropic", model: "claude-sonnet" },
  opus: { vendor: "anthropic", model: "claude-opus" },
  codex: { vendor: "openai", model: "gpt-6.2-sol" },
  hunyuan: { vendor: "tencent", model: "hy4-flash" },
  gemini: { vendor: "google", model: "gemini-4-hydrogen-high" },
}
export const verdict = (
  judge: keyof typeof judges,
  no: readonly string[] = [],
  change: Partial<Filed["verdict"]> = {},
): Filed => ({
  file: `kpi/${judge}.json`,
  verdict: {
    block: "kpi",
    definition: sheet.definition,
    checklist: sheet.checklist,
    judge: judges[judge],
    date: "2026-11-29",
    images,
    answers: Object.fromEntries(
      sheet.styles.map((style) => [
        style,
        Object.fromEntries(
          sheet.rules.map(({ id }) => [
            id,
            no.includes(`${style}/${id}`)
              ? { answer: "no", evidence: `${id} broken in ${style}` }
              : { answer: "yes", evidence: `${style} number above the title` },
          ]),
        ),
      ]),
    ),
    ...change,
  },
})
