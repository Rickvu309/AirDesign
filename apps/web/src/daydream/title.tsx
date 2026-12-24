import { memo, useState } from "react"
import { faceStyle } from "@/daydream/lettering"
import { lookFor, looks, tone, type LookName } from "@/daydream/looks"
import { readsLeftward, widthOf } from "@/daydream/measure"
import { setTitle, type Spot } from "@/daydream/title-sets"
import { titleWords } from "@/daydream/words"

const titleLooks: readonly LookName[] = ["navy", "sun", "pink", "swiss", "blue", "paper", "sky", "mint"]

export type TitleText = {
  readonly text: string
  readonly turn: number
  readonly looks: readonly LookName[]
  readonly aside: string
}

export function titleLook({ text, turn, looks: chosen }: TitleText): LookName {
  const count = titleWords(text).length
  return chosen[(count - 1 + turn) % Math.max(1, chosen.length)] ?? titleLooks[(count + turn) % titleLooks.length]!
}

type Spill = { readonly look: LookName; readonly under: LookName; readonly from: Spot }

const center: Spot = { x: 320, y: 180, size: 0 }

export const TitleCard = memo(function TitleCard({ title, still }: { title: TitleText; still: boolean }) {
  const words = titleWords(title.text)
  const name = titleLook(title)
  const look = lookFor(looks[name], title.text)
  const top = title.aside === "" ? 0 : 24
  const { spots, shape } = setTitle(words, look, words.length + title.turn, top)
  const last = spots.at(-1) ?? center
  const [spill, setSpill] = useState<Spill>({ look: name, under: name, from: center })
  const [settled, setSettled] = useState(last)
  if (spill.look !== name) setSpill({ look: name, under: still ? name : spill.look, from: settled })
  if (settled !== last && (settled.x !== last.x || settled.y !== last.y || settled.size !== last.size)) setSettled(last)
  const stop = Math.max(last.size * 0.17, 7)
  const final = words.at(-1)!
  const stopX = readsLeftward(final)
    ? last.x - last.size * 0.07 - stop
    : last.x + (widthOf(final, look) * last.size) / 100 + last.size * 0.07
  return (
    <>
      <div data-part="paper" data-look={spill.under} />
      {spill.under !== name && (
        <div
          key={name}
          data-part="spill"
          style={{ left: spill.from.x - 60, top: spill.from.y, background: tone.paper }}
          onAnimationEnd={() => setSpill({ ...spill, under: name })}
        />
      )}
      <div
        data-part="shape"
        style={{
          background: shape.soft ? tone.faint : tone.accent,
          borderRadius: shape.round ? "50%" : 0,
          transform: `translate(${shape.x}px,${shape.y}px) scale(${shape.width / 100},${shape.height / 100})`,
        }}
      />
      <div
        data-part="stop"
        style={{
          background: tone.accent,
          transform: `translate(${Math.min(stopX, 634 - stop).toFixed(1)}px,${(last.y + last.size * 0.86 - stop).toFixed(1)}px) scale(${(stop / 100).toFixed(3)})`,
        }}
      />
      {title.aside !== "" && <div data-part="aside">{title.aside}</div>}
      {words.map((word, index) => {
        const { x, y, size } = spots[index]!
        return (
          <div
            key={index}
            data-part="title-word"
            style={{
              ...faceStyle(look, 100),
              transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${(size / 100).toFixed(4)})`,
            }}
          >
            {word}
          </div>
        )
      })}
    </>
  )
})
