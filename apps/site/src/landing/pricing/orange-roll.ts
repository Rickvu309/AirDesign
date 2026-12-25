import { follow, lerp } from "../motion/curves"
import { holdsStill, partsOf, whileNear } from "../motion/page-motion"

const degreesPerScreen = -150
const rollRate = 8

export function rollOrange(zero: HTMLElement): void {
  if (holdsStill()) return
  const orange = partsOf(zero)("[data-orange]")
  let turn = 0
  whileNear(zero, (seconds) => {
    const share = zero.getBoundingClientRect().top / innerHeight
    turn = lerp(turn, share * degreesPerScreen, follow(rollRate, seconds))
    orange.style.transform = `rotate(${turn}deg)`
  })
}
