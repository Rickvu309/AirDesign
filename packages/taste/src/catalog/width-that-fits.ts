import type { Variables } from "@airdesign/doom"
import type { Room } from "../families/kit/index.js"

export const widthSteps = (variables: Variables) => ({
  step: Number(variables["sizing.blockFit.widthStep"]),
  halvings: Number(variables["sizing.blockFit.halvings"]),
})

export function widthThatFits(
  choose: (room: Room) => { readonly laid?: { readonly fault: unknown } },
  room: Room,
  from: number,
  widest: number,
  { step, halvings }: { readonly step: number; readonly halvings: number },
) {
  const fits = (w: number) => {
    const { laid } = choose({ ...room, w })
    return laid !== undefined && laid.fault === undefined
  }
  if (from >= widest || !fits(widest)) return undefined
  let [short, enough] = [from, widest]
  const stopAt = Math.max(1, step)
  for (let left = halvings; left > 0 && enough - short > stopAt; left -= 1) {
    const middle = Math.round((short + enough) / 2)
    if (fits(middle)) enough = middle
    else short = middle
  }
  return enough
}
