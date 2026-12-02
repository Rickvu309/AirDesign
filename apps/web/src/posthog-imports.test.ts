import { expect, it } from "vitest"

const sources = import.meta.glob<string>(
  ["../**/*.{ts,tsx,js,jsx,mts,mjs,cts,cjs}", "../package.json", "!../node_modules/**", "!../dist/**"],
  { query: "?raw", import: "default", eager: true },
)

it("keeps the PostHog SDK out of the editor", () => {
  const references = Object.entries(sources)
    .filter(([, source]) => /["'`]posthog-js(?:[/@"'`])/.test(source))
    .map(([file]) => file)
  expect(references).toEqual([])
})
