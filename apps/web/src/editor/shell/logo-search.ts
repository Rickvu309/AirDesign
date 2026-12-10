import { brandQuery, logoRoutes, type LogoCandidate } from "@airdesign/catalog"
import { useEffect, useState } from "react"
import { post } from "@/decks/deck-request"

export type FoundLogo = {
  readonly id: string
  readonly name: string
  readonly from: LogoCandidate["from"]
  readonly kind: LogoCandidate["kind"]
  readonly file: File
  readonly url: string
}

export type LogoSearch =
  | { readonly state: "idle" | "waiting" }
  | { readonly state: "found"; readonly logos: readonly FoundLogo[] }
  | { readonly state: "none" | "small" | "offline" | "limit" }

const idle: LogoSearch = { state: "idle" }
const waiting: LogoSearch = { state: "waiting" }
const pause = 250
const answers = new Map<string, LogoSearch>()

function decoded(logo: LogoCandidate): FoundLogo {
  const bytes = Uint8Array.from(atob(logo.data), (char) => char.charCodeAt(0))
  const extension = logo.type === "image/svg+xml" ? "svg" : (logo.type.split("/")[1] ?? "png")
  const file = new File([bytes], `${logo.name}.${extension}`, { type: logo.type })
  return { id: logo.id, name: logo.name, from: logo.from, kind: logo.kind, file, url: URL.createObjectURL(file) }
}

export async function findLogos(query: string): Promise<LogoSearch> {
  const kept = answers.get(query)
  if (kept !== undefined) return kept
  if (typeof navigator !== "undefined" && navigator.onLine === false) return { state: "offline" }
  let raw: unknown
  try {
    raw = await post(logoRoutes.find.path, { query })
  } catch {
    return { state: "offline" }
  }
  const found = logoRoutes.find.result(raw)
  const answer: LogoSearch = found.ok
    ? found.logos.length === 0
      ? { state: "none" }
      : { state: "found", logos: found.logos.map(decoded) }
    : found.refusal === "small"
      ? { state: "small" }
      : found.refusal === "none"
        ? { state: "none" }
        : found.refusal === "limit"
          ? { state: "limit" }
          : idle
  if (answer.state !== "idle" && answer.state !== "limit") answers.set(query, answer)
  return answer
}

export function useLogoSearch(words: string): LogoSearch {
  const query = brandQuery(words) === undefined || words.length < 2 ? "" : words
  const [search, setSearch] = useState<{ readonly query: string; readonly answer: LogoSearch }>({
    query: "",
    answer: idle,
  })
  useEffect(() => {
    if (query === "") return
    let live = true
    const wait = window.setTimeout(() => {
      void findLogos(query).then((answer) => {
        if (live) setSearch({ query, answer })
      })
    }, pause)
    return () => {
      live = false
      window.clearTimeout(wait)
    }
  }, [query])
  if (query === "") return idle
  return search.query === query ? search.answer : (answers.get(query) ?? waiting)
}
