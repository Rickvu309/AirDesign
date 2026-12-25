import type { Cast } from "./cast"
import { askName, lampOn, openCurtain } from "./curtain"
import { haveIdea, lightsOut, starsBecomeSlide } from "./dream"
import { enterAira } from "./entrance"
import { askTopic } from "./question"
import { houseRises, intoEditor, wakeUp } from "./waking"

export async function playShow(cast: Cast): Promise<void> {
  const { reel, house, board, onTopic } = cast
  reel.frame((dt, time) => {
    if (board.read().scene !== "night") return false
    house.draw(dt, time)
    return true
  })
  await lampOn(cast)
  const name = await askName(cast)
  await openCurtain(cast, name)
  const glow = await enterAira(cast, cast.name !== undefined)
  const asked = await askTopic(cast)
  const drawn = onTopic(asked.words, name)
  await lightsOut(cast, asked, glow)
  const slide = await haveIdea(cast, drawn)
  if (slide === undefined) {
    board.set({ scene: "leaving" })
    await reel.wait(500)
    return
  }
  await starsBecomeSlide(cast, slide, asked)
  await houseRises(cast, asked.seconds)
  await wakeUp(cast, slide)
  await intoEditor(cast, slide)
}
