import type { Kit } from "../../parts/index.js"
import { type ServiceWords, serviceFootprint, serviceSizes } from "../flows/index.js"
import type { ZonePart } from "../zones/index.js"

export function wordsOf({ name, does, technology }: ZonePart, kit: Kit): ServiceWords {
  const role = does.split("\n")[0]?.trim() ?? ""
  const told = [...does.split("\n").slice(1), technology]
    .map((line) => line.trim())
    .filter(Boolean)
    .join(", ")
  const level = kit.number("{sizing.rows.level}")
  return kit.number("{sizing.rows.short}") > 0
    ? { name, role: [role, told].filter(Boolean).join(", "), technology: "", short: true }
    : { name, role, technology: told, level }
}

export const besideTile = (kit: Kit) => {
  const { tile, gap } = serviceSizes(kit)
  return tile > 0 ? tile + gap : 0
}

export function cardHeight(part: ZonePart, width: number, kit: Kit, stacked = false) {
  const room = Math.max(1, (stacked ? width : width - besideTile(kit)) - kit.number("{space.050}"))
  return serviceFootprint(wordsOf(part, kit), kit, room, stacked).h
}

export function longestWord(parts: readonly ZonePart[], kit: Kit) {
  return Math.ceil(
    Math.max(
      ...parts.flatMap(({ name, does, technology }) => [
        ...name.split(/\s+/u).map((each) => kit.labelSize(`**${each}**`, "body").w),
        ...`${does} ${technology}`.split(/\s+/u).map((each) => kit.labelSize(each, "caption").w),
      ]),
    ),
  )
}

export function cardWidthOf(parts: readonly ZonePart[], kit: Kit, stacked = false) {
  if (parts.length === 0) return 0
  const text = Math.max(kit.number("{sizing.rows.text.w}"), longestWord(parts, kit))
  const most = stacked ? Math.max(text, serviceSizes(kit).tile) : besideTile(kit) + text
  return Math.min(
    most,
    Math.max(...parts.map((part) => serviceFootprint(wordsOf(part, kit), kit, undefined, stacked).w)),
  )
}
