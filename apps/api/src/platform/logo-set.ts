import { readFileSync } from "node:fs"
import { gunzipSync } from "node:zlib"
import type { BrandQuery, LogoSource } from "@airdesign/catalog"

export type SetLogo = {
  readonly from: LogoSource
  readonly licence: string
  readonly kind: "logo" | "mark"
  readonly svg: string
  readonly width: number
  readonly height: number
}

export type SetBrand = {
  readonly name: string
  readonly words: readonly string[]
  readonly domains: readonly string[]
  readonly logos: readonly SetLogo[]
}

export type LogoSet = {
  readonly byWord: ReadonlyMap<string, readonly SetBrand[]>
  readonly byDomain: ReadonlyMap<string, readonly SetBrand[]>
}

const setFile = new URL("../../logos/logo-set.json.gz", import.meta.url)

function indexed(brands: readonly SetBrand[]): LogoSet {
  const byWord = new Map<string, SetBrand[]>()
  const byDomain = new Map<string, SetBrand[]>()
  const add = (map: Map<string, SetBrand[]>, key: string, brand: SetBrand) =>
    map.set(key, [...(map.get(key) ?? []), brand])
  for (const brand of brands) {
    for (const word of brand.words) add(byWord, word, brand)
    for (const domain of brand.domains) add(byDomain, domain, brand)
  }
  return { byWord, byDomain }
}

let loaded: LogoSet | undefined

export function bundledSet(): LogoSet {
  loaded ??= indexed(
    (JSON.parse(gunzipSync(readFileSync(setFile)).toString("utf8")) as { readonly brands: readonly SetBrand[] }).brands,
  )
  return loaded
}

export function bundledBrands(set: LogoSet, query: BrandQuery): readonly SetBrand[] {
  const named = set.byWord.get(query.word) ?? []
  const sited = query.domain === undefined ? [] : (set.byDomain.get(query.domain) ?? [])
  const nameFirst = sited.filter((brand) => brand.words.includes(query.word))
  const found = query.domain === undefined ? named : [...nameFirst, ...named, ...sited]
  return [...new Set(found)]
}
