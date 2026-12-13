import type { Hex } from "@airdesign/doom"
import { useEffect, useState } from "react"
import type { packPaint } from "./pack-art.js"

export type IconNode = readonly [string, Readonly<Record<string, unknown>>, (readonly IconNode[])?]

export type PackArtwork = {
  readonly kind: "pack"
  readonly viewBox: string
  readonly nodes: readonly IconNode[]
  readonly paint: typeof packPaint
}

export type IconArtwork = { readonly kind: "line"; readonly nodes: readonly IconNode[] } | PackArtwork

type LucideModule = { readonly __iconData?: { readonly node: readonly IconNode[] } }

type PackIcons = Readonly<Record<string, { readonly viewBox: string; readonly nodes: readonly IconNode[] }>>

type Loaders = Readonly<Record<string, () => Promise<unknown>>>

let lucideLoaders: Promise<Loaders> | undefined
function lucideIcons(): Promise<Loaders> {
  lucideLoaders ??= import("lucide-react/dynamicIconImports.mjs").then(
    (module) => module.default as Loaders,
    (error: unknown) => {
      lucideLoaders = undefined
      throw error
    },
  )
  return lucideLoaders
}

const packs: Readonly<Record<string, () => Promise<{ readonly icons: unknown }>>> = {
  aws: () => import("./icon-packs/aws.js"),
  azure: () => import("./icon-packs/azure.js"),
  gcp: () => import("./icon-packs/gcp.js"),
  k8s: () => import("./icon-packs/k8s.js"),
  tech: () => import("./icon-packs/tech.js"),
}

const packLoads = new Map<string, Promise<PackIcons>>()
function packIcons(pack: string): Promise<PackIcons> {
  let load = packLoads.get(pack)
  if (load === undefined) {
    load = packs[pack]!().then(
      (module) => module.icons as PackIcons,
      (error: unknown) => {
        packLoads.delete(pack)
        throw error
      },
    )
    packLoads.set(pack, load)
  }
  return load
}

const lucide = "lucide"
const held = new Map<string, IconArtwork | null>()
const pending = new Map<string, Promise<void>>()

function keyOf(name: string): { readonly key: string; readonly pack: string; readonly slug: string } {
  const at = name.indexOf("/")
  const pack = at === -1 ? lucide : name.slice(0, at)
  const slug = at === -1 ? name : name.slice(at + 1)
  return { key: `${pack}/${slug}`, pack, slug }
}

async function artworkOf(pack: string, slug: string): Promise<IconArtwork | null> {
  if (pack === lucide) {
    const found = await lucideIcons()
    const module = (Object.hasOwn(found, slug) ? await found[slug]?.() : undefined) as LucideModule | undefined
    const nodes = module?.__iconData?.node
    return nodes === undefined ? null : { kind: "line", nodes }
  }
  if (!Object.hasOwn(packs, pack)) return null
  const [icons, { packPaint }] = await Promise.all([packIcons(pack), import("./pack-art.js")])
  const icon = Object.hasOwn(icons, slug) ? icons[slug] : undefined
  return icon === undefined ? null : { kind: "pack", viewBox: icon.viewBox, nodes: icon.nodes, paint: packPaint }
}

export function iconNodes(name: string): IconArtwork | null | undefined {
  return held.get(keyOf(name).key)
}

export function loadIcon(name: string): Promise<void> {
  const { key, pack, slug } = keyOf(name)
  if (held.has(key)) return Promise.resolve()
  let load = pending.get(key)
  if (load === undefined) {
    load = artworkOf(pack, slug)
      .then((artwork) => void held.set(key, artwork))
      .catch(() => void held.set(key, null))
    pending.set(key, load)
  }
  return load
}

export type PaintedIcon = {
  readonly kind: "line" | "pack"
  readonly viewBox: string
  readonly nodes: readonly IconNode[]
}

export async function paintedIcon(name: string, tint: Hex | undefined): Promise<PaintedIcon | null> {
  await loadIcon(name)
  const artwork = iconNodes(name) ?? null
  if (artwork === null) return null
  if (artwork.kind === "line") return { kind: "line", viewBox: "0 0 24 24", nodes: artwork.nodes }
  return { kind: "pack", viewBox: artwork.viewBox, nodes: artwork.paint(artwork.nodes, "", tint, artwork.viewBox) }
}

export function useIcons(names: readonly string[]): boolean {
  const key = [...new Set(names)].sort().join(" ")
  const [, settle] = useState(0)
  const missing = key === "" ? [] : key.split(" ").filter((name) => !held.has(keyOf(name).key))
  useEffect(() => {
    if (missing.length === 0) return
    let current = true
    void Promise.all(missing.map(loadIcon)).then(() => current && settle((count) => count + 1))
    return () => {
      current = false
    }
  }, [key])
  return missing.length === 0
}
