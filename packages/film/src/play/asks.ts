import { type Later, later } from "../later.js"
import { type FromDrawer, type LookAsk, nothingSeen, type Seen, type StillAsk } from "../work/messages.js"
import type { Order } from "./drawer.js"

type Asked<Ask, Answer> = { readonly ask: Ask; readonly answer: Later<Answer> }
type Answered = Extract<FromDrawer, { kind: "still" | "looked" }>

export function asksOf(send: (order: Order) => void) {
  const stills = new Map<number, Asked<StillAsk, ImageBitmap | null>>()
  const looks = new Map<number, Asked<LookAsk, Seen>>()
  let last = 0
  return {
    async still(bare: Omit<StillAsk, "id">): Promise<ImageBitmap | null> {
      const ask = { ...bare, id: ++last }
      const answer = later<ImageBitmap | null>()
      stills.set(ask.id, { ask, answer })
      send({ kind: "still", ask })
      return answer.promise
    },
    async look(bare: Omit<LookAsk, "id">): Promise<Seen> {
      const ask = { ...bare, id: ++last }
      const answer = later<Seen>()
      looks.set(ask.id, { ask, answer })
      send({ kind: "look", ask })
      return answer.promise
    },
    hear(message: Answered) {
      if (message.kind === "still") {
        stills.get(message.id)?.answer.resolve(message.image)
        stills.delete(message.id)
        return
      }
      looks.get(message.id)?.answer.resolve(message.seen)
      looks.delete(message.id)
    },
    again() {
      for (const { ask } of stills.values()) send({ kind: "still", ask })
      for (const { ask } of looks.values()) send({ kind: "look", ask })
    },
    end() {
      for (const { answer } of stills.values()) answer.resolve(null)
      for (const { answer } of looks.values()) answer.resolve(nothingSeen)
      stills.clear()
      looks.clear()
    },
  }
}
