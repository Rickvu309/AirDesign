import { channels, contrastRatio, resolveColor } from "../color.js"
import { deckOf } from "../deck-of.js"
import type { Doom, Node } from "../doom.js"
import { parentOf, propOf } from "../doom-walk.js"
import { slideBase } from "../findings/layout-contrast.js"
import type { Color } from "../paint.js"
import { resolvePaints } from "../layout/resolve-paint.js"
import { slideBackground } from "../layout/resolve-slide.js"

const nearWhite = 1.2

function backdropOf(doom: Doom, node: Node): ReturnType<typeof slideBase> {
  const { theme } = deckOf(doom)
  for (let at: Node | undefined = node; at !== undefined; at = doom.nodes.get(parentOf(at)?.id as never)) {
    if (at.type === "slide") return slideBase(slideBackground(doom, at.id))
    const paints = resolvePaints(propOf(at, "fills"), theme).filter((paint) => paint.opacity > 0)
    if (paints.length > 0) return slideBase(paints)
  }
  return null
}

export function needsCard(doom: Doom, parent: Node, alpha: boolean | undefined, card: Color): boolean {
  if (alpha !== false) return false
  const backdrop = backdropOf(doom, parent)
  const fill = channels(resolveColor(card, deckOf(doom).theme))
  return backdrop === null || contrastRatio(backdrop, fill) >= nearWhite
}
