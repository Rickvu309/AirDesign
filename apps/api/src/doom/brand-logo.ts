import { createHash } from "node:crypto"

import type { BrandQuery, LogoCandidate, LogoMiss, LogoSource } from "@airdesign/catalog"
import type { Hex } from "@airdesign/doom"

import { logoDevLogo, type LogoDev, type LogoDevLogo } from "../platform/logo-dev.js"
import { bundledBrands, bundledSet, type LogoSet } from "../platform/logo-set.js"
import type { PinnedNet } from "../platform/pinned-net.js"
import type { Sql } from "../platform/pool.js"
import { nodeNet } from "../platform/image-fetch.js"
import { pageNet, siteIcons, type FoundIcon } from "../platform/site-icons.js"

export type Logo = Omit<LogoCandidate, "data"> & {
  readonly bytes: Uint8Array
  readonly alpha: boolean
  readonly color?: Hex
}

export type LogosAnswer =
  | { readonly ok: true; readonly logos: readonly Logo[] }
  | { readonly ok: false; readonly miss: LogoMiss | "limit" }

export type LogoFinder = {
  readonly set?: () => LogoSet
  readonly page?: PinnedNet
  readonly image?: PinnedNet
  readonly logoDev?: LogoDev
  readonly now?: () => number
  readonly wait?: number
  readonly admit?: () => Promise<boolean>
}

export const coldWait = 1_800
const shown = 4
const keptHit = 30 * 24 * 60 * 60 * 1000
const keptMiss = 24 * 60 * 60 * 1000

const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")

function bundled(set: LogoSet, query: BrandQuery): Logo[] {
  return bundledBrands(set, query)
    .flatMap((brand) =>
      brand.logos.map((logo) => {
        const bytes = new TextEncoder().encode(logo.svg)
        return {
          id: sha(bytes),
          name: brand.name,
          from: logo.from,
          licence: logo.licence,
          kind: logo.kind,
          width: logo.width,
          height: logo.height,
          type: "image/svg+xml",
          bytes,
          alpha: true,
        }
      }),
    )
    .slice(0, shown)
}

type Found = {
  readonly id: string
  readonly name: string
  readonly from: LogoSource
  readonly licence: string
  readonly color?: Hex
}
type Kept = { readonly found: readonly Found[]; readonly miss?: LogoMiss }
type FileRow = { type: string; bytes: Buffer; width: number; height: number; alpha: boolean }

async function keptFind(db: Sql, key: string, now: number): Promise<Kept | undefined> {
  const row = (
    await db.query<{ checked: Date; found: Kept }>("select checked, found from deck.logo_find where key = $1", [key])
  ).rows[0]
  if (row === undefined) return undefined
  const age = now - row.checked.getTime()
  return age < (row.found.found.length > 0 ? keptHit : keptMiss) ? row.found : undefined
}

async function filesOf(db: Sql, found: readonly Found[]): Promise<Logo[] | undefined> {
  const logos: Logo[] = []
  for (const each of found) {
    const row = (
      await db.query<FileRow>("select type, bytes, width, height, alpha from deck.logo_file where sha256 = $1", [
        each.id,
      ])
    ).rows[0]
    if (row === undefined) return undefined
    logos.push({
      ...each,
      kind: "icon",
      type: row.type,
      width: row.width,
      height: row.height,
      alpha: row.alpha,
      bytes: new Uint8Array(row.bytes),
    })
  }
  return logos
}

async function keep(db: Sql, key: string, now: number, kept: Kept, icon?: FoundIcon & { readonly id: string }) {
  if (icon !== undefined)
    await db.query(
      `insert into deck.logo_file (sha256, type, bytes, width, height, alpha) values ($1, $2, $3, $4, $5, $6)
       on conflict (sha256) do nothing`,
      [icon.id, icon.type, Buffer.from(icon.bytes), icon.width, icon.height, icon.alpha],
    )
  await db.query(
    `insert into deck.logo_find (key, checked, found) values ($1, $2, $3)
     on conflict (key) do update set checked = excluded.checked, found = excluded.found`,
    [key, new Date(now), JSON.stringify(kept)],
  )
}

async function upstream(query: BrandQuery & { readonly domain: string }, finder: LogoFinder, deadline: number) {
  const steps: { readonly from: LogoSource; readonly licence: string; readonly run: () => Promise<LogoDevLogo> }[] = []
  if (finder.page !== undefined && finder.image !== undefined) {
    const net = { page: finder.page, image: finder.image }
    steps.push({ from: "site", licence: "the brand's own site", run: () => siteIcons(query.domain, net, deadline) })
  }
  const { logoDev } = finder
  if (logoDev !== undefined)
    steps.push({ from: "logo.dev", licence: "Logo.dev API", run: () => logoDevLogo(query.domain, logoDev, deadline) })
  let miss: LogoMiss = "none"
  for (const step of steps) {
    const late = new Promise<LogoDevLogo>((done) => {
      const timer = setTimeout(() => done({ ok: false, miss: "none" }), Math.max(0, deadline - Date.now()))
      timer.unref()
    })
    const answer = await Promise.race([step.run().catch((): LogoDevLogo => ({ ok: false, miss: "none" })), late])
    if (answer.ok)
      return {
        from: step.from,
        licence: step.licence,
        icon: answer.icon,
        ...(answer.color === undefined ? {} : { color: answer.color }),
      }
    if (answer.miss === "small") miss = "small"
  }
  return miss
}

export async function findLogos(db: Sql, query: BrandQuery, finder: LogoFinder = {}): Promise<LogosAnswer> {
  const found = bundled((finder.set ?? bundledSet)(), query)
  if (found.length > 0) return { ok: true, logos: found }
  if (query.domain === undefined) return { ok: false, miss: "none" }
  const now = (finder.now ?? Date.now)()
  const kept = await keptFind(db, query.key, now)
  if (kept !== undefined) {
    if (kept.found.length === 0) return { ok: false, miss: kept.miss ?? "none" }
    const logos = await filesOf(db, kept.found)
    if (logos !== undefined) return { ok: true, logos }
  }
  if (finder.admit !== undefined && !(await finder.admit())) return { ok: false, miss: "limit" }
  const got = await upstream({ ...query, domain: query.domain }, finder, now + (finder.wait ?? coldWait))
  if (typeof got === "string") {
    await keep(db, query.key, now, { found: [], miss: got })
    return { ok: false, miss: got }
  }
  const id = sha(got.icon.bytes)
  const each: Found = {
    id,
    name: query.domain,
    from: got.from,
    licence: got.licence,
    ...("color" in got ? { color: got.color } : {}),
  }
  await keep(db, query.key, now, { found: [each] }, { ...got.icon, id })
  const { bytes, type, width, height, alpha } = got.icon
  return { ok: true, logos: [{ ...each, kind: "icon", bytes, type, width, height, alpha }] }
}

export const logoAnswer = (logo: Logo): LogoCandidate => {
  const { bytes, alpha: _alpha, color: _color, ...rest } = logo
  return { ...rest, data: Buffer.from(bytes).toString("base64") }
}

export function logoFinder(nets: {
  readonly imageNet?: PinnedNet | undefined
  readonly logoNet?: PinnedNet | undefined
  readonly logoDevKey?: string | undefined
}): LogoFinder {
  const page = nets.logoNet ?? pageNet
  const image = nets.imageNet ?? nets.logoNet ?? nodeNet
  return {
    page,
    image,
    ...(nets.logoDevKey === undefined ? {} : { logoDev: { key: nets.logoDevKey, net: page, image } }),
  }
}
