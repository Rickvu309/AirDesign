import * as z from "zod/v4"
import { fieldRefusal, readInput } from "./wire.js"

const brandPrefix = "brand:"
const brandLength = 100
const addressLength = 2_000

export type BrandQuery = {
  readonly key: string
  readonly domain?: string
  readonly word: string
  readonly deeper?: true
}

const wordOf = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")

const domainShape = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/

function domainOf(text: string): string | undefined {
  const bare = text
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[/?#].*$/, "")
    .replace(/^www\d?\./, "")
  return domainShape.test(bare) ? bare : undefined
}

const pairSuffixes = new Set([
  "co.uk",
  "org.uk",
  "com.au",
  "co.jp",
  "com.br",
  "co.in",
  "co.nz",
  "com.sg",
  "com.vn",
  "co.kr",
  "com.cn",
  "com.mx",
  "co.za",
])

const suffixLabels = (labels: readonly string[]) => (pairSuffixes.has(labels.slice(-2).join(".")) ? 2 : 1)

function siteOnly(domain: string): boolean {
  const labels = domain.split(".")
  return labels.length === suffixLabels(labels) + 1
}

function nameOfDomain(domain: string): string {
  const labels = domain.split(".")
  return siteOnly(domain) ? wordOf(labels[0]!) : wordOf(domain)
}

export function brandQuery(raw: string): BrandQuery | undefined {
  const text = raw.trim()
  if (text === "" || text.length > brandLength) return undefined
  const domain = /\s/.test(text) ? undefined : domainOf(text)
  if (domain !== undefined)
    return {
      key: `domain:${domain}`,
      domain,
      word: nameOfDomain(domain),
      ...(siteOnly(domain) ? {} : { deeper: true }),
    }
  const word = wordOf(text)
  return word === "" ? undefined : { key: `name:${word}`, word }
}

export function brandImage(name: string): BrandQuery | undefined {
  return name.startsWith(brandPrefix) ? brandQuery(name.slice(brandPrefix.length)) : undefined
}

const logoSources = ["logos", "svgl", "wikidata", "simple-icons", "site", "logo.dev"] as const

export type LogoSource = (typeof logoSources)[number]

export type LogoCandidate = {
  readonly id: string
  readonly name: string
  readonly from: LogoSource
  readonly licence: string
  readonly kind: "logo" | "mark" | "icon"
  readonly width: number
  readonly height: number
  readonly type: string
  readonly data: string
}

export type LogoMiss = "none" | "small"

export type LogosFound =
  | { readonly ok: true; readonly logos: readonly LogoCandidate[] }
  | { readonly ok: false; readonly refusal: "field" | "session" | "payload" | "limit" | LogoMiss }

const candidate = z.object({
  id: z.string().regex(/^[0-9a-f]{64}$/),
  name: z.string().max(200),
  from: z.enum(logoSources),
  licence: z.string().max(200),
  kind: z.enum(["logo", "mark", "icon"]),
  width: z.number().positive(),
  height: z.number().positive(),
  type: z.string().max(40),
  data: z.string(),
})

const found = z.union([
  z.object({ ok: z.literal(true), logos: z.array(candidate).max(8) }),
  z.object({ ok: z.literal(false), refusal: z.enum(["field", "session", "limit", "none", "small"]) }),
])

const sitePicture = z.object({
  ok: z.literal(true),
  picture: z.object({ type: z.enum(["image/jpeg", "image/png", "image/webp"]), data: z.string() }),
})

export type SitePicture = z.infer<typeof sitePicture>["picture"]

export const logoRoutes = {
  find: {
    path: "/logos/find",
    read: readInput(z.strictObject({ query: z.string().min(1).max(brandLength) }), () => fieldRefusal),
    result: (raw: unknown): LogosFound => {
      const parsed = found.safeParse(raw)
      return parsed.success ? parsed.data : { ok: false, refusal: "payload" }
    },
  },
  site: {
    path: "/logos/site",
    read: readInput(z.strictObject({ page: z.string().min(1).max(addressLength) }), () => fieldRefusal),
    result: (raw: unknown): SitePicture | undefined => sitePicture.safeParse(raw).data?.picture,
  },
} as const
