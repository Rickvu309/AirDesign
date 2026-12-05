import type { Sample } from "./fixture-variants.js"

export const requestCacheSamples: Readonly<Record<string, Sample>> = {
  "cache-pattern": { title: "A catalogue hit skips PostgreSQL" },
  "request-path": { title: "The orders store takes half the checkout budget" },
}

export const requestCacheVariants: Readonly<Record<string, Sample>> = {
  "cache-pattern/read-through": { title: "Redis fetches missing product rows" },
  "cache-pattern/write-behind": { title: "Redis saves price changes to PostgreSQL later" },
}
