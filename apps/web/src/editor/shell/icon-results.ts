import type { IconPack } from "@airdesign/catalog/icon-search"
import { useEffect, useState } from "react"

export type PackTab = IconPack | "all"

export const packTabs: readonly PackTab[] = ["all", "lucide", "aws", "gcp", "azure", "k8s", "tech"]

export type IconResult = { readonly name: string; readonly label: string }

type Search = typeof import("@airdesign/catalog/icon-search")

const shown = 32
const lucide = "lucide/"

const startingIcons: readonly string[] = [
  "rocket",
  "lightbulb",
  "star",
  "heart",
  "target",
  "trophy",
  "users",
  "globe",
  "shield-check",
  "clock",
  "calendar",
  "mail",
  "phone",
  "map-pin",
  "chart-line",
  "chart-pie",
  "settings",
  "zap",
  "check",
  "leaf",
  "cloud",
  "lock",
  "search",
  "flag",
]

const starting = (most: number): readonly IconResult[] =>
  startingIcons.slice(0, most).map((name) => ({ name, label: name }))

const placed = ({ name, label }: { readonly name: string; readonly label: string }): IconResult =>
  name.startsWith(lucide) ? { name: name.slice(lucide.length), label: name.slice(lucide.length) } : { name, label }

let loading: Promise<Search> | undefined
function loadSearch(): Promise<Search> {
  loading ??= import("@airdesign/catalog/icon-search").then(
    (search) => {
      search.isIconName("")
      return search
    },
    (error: unknown) => {
      loading = undefined
      throw error
    },
  )
  return loading
}

export function useIconSearch(): Search | undefined {
  const [search, setSearch] = useState<Search>()
  useEffect(() => {
    let current = true
    void loadSearch().then((found) => current && setSearch(() => found))
    return () => {
      current = false
    }
  }, [])
  return search
}

export function iconResults(
  search: Search | undefined,
  words: string,
  tab: PackTab,
  browsing: boolean,
): readonly IconResult[] {
  if (words === "") {
    if (tab === "all") return starting(browsing ? 12 : 8)
    if (tab === "lucide") return starting(startingIcons.length)
    return search === undefined ? [] : search.iconsIn(tab, shown).map(placed)
  }
  if (search === undefined) return []
  return search.findIcons(words, tab === "all" ? undefined : tab, shown).map(placed)
}
