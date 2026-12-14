import type { Kit } from "../../parts/index.js"
import { posterSizes, type BadgeColors } from "../zones/index.js"

const stageBadge: BadgeColors = { disc: { var: "text" }, ink: { var: "background" } }

export function stagePosterSizes(kit: Kit) {
  const base = posterSizes(kit)
  return {
    ...base,
    badgeSideOf: (number: number) =>
      String(number).length > 1
        ? Math.max(
            base.badgeSide,
            Math.ceil(
              kit.labelSize(`**${String(number)}**`, "caption", undefined, base.text).w +
                base.clearance +
                base.labelInset,
            ),
          )
        : base.badgeSide,
    badgeColors: stageBadge,
  }
}
