import { countsOf, hasDeck, landEdit } from "../history/index.js"
import { type Doom, type Landed, type Refusal, isRefusal } from "../model/index.js"

export function applyMarking(doom: Doom, landed: Landed): Doom | Refusal {
  const landing = landEdit(doom, landed, { counts: () => countsOf(doom), deck: () => hasDeck(doom), marks: true })
  return isRefusal(landing) ? landing : landing.doom
}
