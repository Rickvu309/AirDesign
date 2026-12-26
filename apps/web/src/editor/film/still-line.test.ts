import type { OpenFilm, Shot } from "@airdesign/film"
import { expect, it } from "vitest"
import { askStill } from "./still-line"

const size = { width: 16, height: 9 }
const shot = {} as Shot

it("draws one picture at a time, an agent's before the timeline's, and none that nobody waits for", async () => {
  const drawn: number[] = []
  const free: (() => void)[] = []
  const draw: OpenFilm["draw"] = (_, frame) => {
    drawn.push(frame)
    return new Promise((resolve) => free.push(() => resolve(null)))
  }
  const player = { draw }
  const first = askStill(player, [shot, 1, size])
  const left = askStill(player, [shot, 2, size])
  const third = askStill(player, [shot, 3, size])
  const agents = askStill(player, [shot, 4, size], true)
  left.leave()
  expect(drawn).toEqual([1])
  for (const { image } of [first, agents, third]) {
    free.shift()!()
    await image
    await Promise.resolve()
  }
  expect(drawn).toEqual([1, 4, 3])
})

it("goes on after a picture that failed", async () => {
  const player = {
    draw: (_: unknown, frame: number) => (frame === 1 ? Promise.reject(new Error("lost")) : Promise.resolve(null)),
  }
  const [lost, next] = [askStill(player, [shot, 1, size]), askStill(player, [shot, 2, size])]
  await expect(lost.image).rejects.toThrow("lost")
  await expect(next.image).resolves.toBeNull()
})
