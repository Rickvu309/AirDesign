import { closestIcons, findIcons, iconPacks, isIconName, type IconPack } from "@airdesign/catalog/icon-search"
import type * as doom from "@airdesign/doom"
import { told, type Answer } from "./answer.js"

const fullName = (icon: string) => (icon.includes("/") ? icon : `lucide/${icon}`)

function listed(names: readonly string[]): string {
  if (names.length <= 1) return names.join("")
  return `${names.slice(0, -1).join(", ")} or ${names.at(-1)!}`
}

function refusal(field: string, icon: string): Answer {
  const name = fullName(icon)
  return told(false, {
    ok: false,
    refusal: "field",
    field,
    note: `field ${field}. ${name} is not an icon AirDesign holds, so nothing landed. Name one it holds, such as ${listed(closestIcons(name))}.`,
  })
}

const iconsShown = 12

const isPack = (pack: unknown): pack is IconPack => (iconPacks as readonly unknown[]).includes(pack)

export function iconsFound(
  fields: Readonly<Record<string, unknown>>,
): readonly { readonly name: string; readonly label: string }[] | Answer {
  if (typeof fields.query !== "string")
    return told(false, {
      ok: false,
      refusal: "field",
      field: "query",
      note: 'field query. Give the words to look for, such as "load balancer".',
    })
  if (fields.pack !== undefined && !isPack(fields.pack))
    return told(false, {
      ok: false,
      refusal: "field",
      field: "pack",
      note: `field pack. ${String(fields.pack)} is not a pack AirDesign holds. Name ${listed([...iconPacks])}, or leave pack out.`,
    })
  return findIcons(fields.query, fields.pack, iconsShown).map(({ name, label }) => ({ name, label }))
}

export function withKnownIcons(intent: doom.Intent | Answer): doom.Intent | Answer {
  if ("fields" in intent || !("icon" in intent) || typeof intent.icon !== "string" || isIconName(fullName(intent.icon)))
    return intent
  return refusal("icon", intent.icon)
}

function unknownIcon(node: doom.TreeNode): string | undefined {
  const geometry = typeof node.props === "function" ? undefined : node.props?.geometry
  if (geometry?.kind === "icon" && !isIconName(geometry.name)) return geometry.name
  for (const child of node.children ?? []) {
    const found = unknownIcon(child)
    if (found !== undefined) return found
  }
  return undefined
}

function pathTo(value: unknown, wanted: string, at: readonly string[]): readonly string[] | undefined {
  if (typeof value === "string") return value.trim() === wanted || fullName(value.trim()) === wanted ? at : undefined
  if (typeof value !== "object" || value === null) return undefined
  for (const [key, each] of Object.entries(value)) {
    const found = pathTo(each, wanted, [...at, key])
    if (found !== undefined) return found
  }
  return undefined
}

export function blockIconRefusal(drawn: doom.TreeNode, asked: unknown, prefix: readonly string[]): Answer | undefined {
  const icon = unknownIcon(drawn)
  if (icon === undefined) return undefined
  const field = pathTo(asked, icon, prefix) ?? (prefix.length > 0 ? prefix : ["block"])
  return refusal(field.join("."), icon)
}
