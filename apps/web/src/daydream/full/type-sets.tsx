import { daydreamCopy } from "@/copy/daydream-copy"
import { Big, Block, Caption, faceStyle, slideHeight, slideWidth } from "@/daydream/lettering"
import { lookFor, tone, type Look } from "@/daydream/looks"
import { capital, letters, pieces, sizeFor, staysWhole, widthOf } from "@/daydream/measure"
import { move } from "@/daydream/moves"

type SetProps = { readonly word: string; readonly look: Look }

const measure = 568
const edge = 36

export function LargeWord({ word, look }: SetProps) {
  const size = sizeFor(word, look, 566, 236)
  const top = slideHeight - 34 - size
  return (
    <>
      <Block x={edge} y={top - 22} width={measure} height={6} color={tone.accent} {...move("wide", 60)} />
      <div data-part="mask" style={{ top: top - 12 }}>
        <Big text={word} look={look} x={edge - size * 0.04} y={0} size={size} color={tone.ink} />
      </div>
      <Caption x={edge} y={32} color={tone.quiet}>
        {daydreamCopy.pointOf(Math.round(size))}
      </Caption>
    </>
  )
}

export function Echo({ word, look }: SetProps) {
  const size = sizeFor(word, look, 566, 216)
  return [-2, 2, -1, 1, 0].map((row) => {
    const far = Math.abs(row)
    return (
      <Big
        key={row}
        text={word}
        look={look}
        x={edge}
        y={slideHeight / 2 - size / 2 + row * size * 0.8}
        size={size}
        color={row === 0 ? tone.accent : "transparent"}
        whole
        moving={row === 0 ? "lift" : "rise"}
        at={120 + far * 130}
        {...(row === 0 ? {} : { style: { WebkitTextStroke: `1.6px ${tone.ink}`, opacity: 1 - far * 0.32 } })}
      />
    )
  })
}

const fields = [
  [tone.accent, tone.onAccent],
  [tone.ink, tone.paper],
  [tone.faint, tone.ink],
  [tone.panel, tone.onPanel],
  [tone.paper, tone.ink],
] as const
const fieldHeights = [230, 300, 180, 330, 250, 200, 310]

export function Fields({ word, look }: SetProps) {
  const each = letters(word)
  if (staysWhole(word) || each.length > 11 || each.length < 2) return <LargeWord word={word} look={look} />
  const width = slideWidth / each.length
  const size = Math.min(width * 1.06, 190)
  return each.map((letter, index) => {
    const [field, ink] = fields[(index * 2 + (index > 4 ? 1 : 0)) % 5]!
    const height = fieldHeights[(index * 3) % 7]!
    const hangs = index % 2 === 1
    return (
      <div key={index}>
        <Block
          x={index * width - 0.5}
          y={hangs ? 0 : slideHeight - height}
          width={width + 1}
          height={height}
          color={field}
          data-letter={index}
          {...move(hangs ? "hang" : "grow", 60 + index * 55)}
        />
        <div
          data-part="big"
          style={{
            left: index * width,
            top: hangs ? height - size - 10 : slideHeight - height + 6,
            width,
            textAlign: "center",
            color: ink,
            ...faceStyle(look, size),
            letterSpacing: 0,
          }}
        >
          <i data-letter={index} {...move("pop", 240 + index * 55)}>
            {letter}
          </i>
        </div>
      </div>
    )
  })
}

export function Cut({ word, look }: SetProps) {
  const size = sizeFor(word, look, 545, 220)
  const half = (at: number, clipPath: string, shift: number, color: string) => (
    <div
      data-part="big"
      style={{
        left: edge + shift,
        top: slideHeight / 2 - size / 2,
        color,
        clipPath,
        ...faceStyle(look, size, 1.04),
      }}
      {...move(shift === 0 ? "rise" : "side", at)}
    >
      {word}
    </div>
  )
  return (
    <>
      <Block x={0} y={180} width={slideWidth} height={180} color={tone.panel} {...move("wide", 40)} />
      {half(200, "inset(-20% -20% 49.6% -20%)", 0, tone.ink)}
      {half(330, "inset(50.4% -20% -20% -20%)", Math.max(9, size * 0.09), tone.onPanel)}
      <Caption x={edge} y={30} color={tone.quiet}>
        {daydreamCopy.twoWays}
      </Caption>
    </>
  )
}

const ringRadius = 142
const ringLength = 2 * Math.PI * ringRadius

export function Orbit({ word, look }: SetProps) {
  if (staysWhole(word)) return <LargeWord word={word} look={look} />
  const unit = widthOf(`${word}  `, look) / 100
  const times = Math.max(1, Math.round(ringLength / (unit * 46)))
  const size = Math.min(48, ringLength / (unit * times))
  const seats = Array.from({ length: times }, () => [...letters(word), "\u00a0", "\u00a0"]).flat()
  const widths = seats.map((letter) => widthOf(letter, look))
  const total = widths.reduce((sum, width) => sum + width, 0)
  const turns = widths.map(
    (width, index) => ((widths.slice(0, index).reduce((sum, each) => sum + each, 0) + width / 2) / total) * 360,
  )
  return (
    <>
      <Block x={224} y={84} width={192} height={192} color={tone.accent} round {...move("pop", 60)} />
      <div data-part="orbit" style={{ left: 320, top: 180, color: tone.ink, ...faceStyle(look, size) }}>
        <div {...move("turn", 120)}>
          {seats.map((letter, index) => (
            <b
              key={index}
              style={{
                transform: `translate(-50%,-50%) rotate(${turns[index]!.toFixed(1)}deg) translateY(${-ringRadius}px)`,
              }}
            >
              {letter}
            </b>
          ))}
        </div>
      </div>
      <div
        data-part="big"
        style={{ left: 220, top: 108, width: 200, textAlign: "center", color: tone.onAccent, ...faceStyle(look, 144) }}
      >
        <i {...move("pop", 260)}>{capital(letters(word)[0] ?? "")}</i>
      </div>
    </>
  )
}

export function DropCap({ word, look }: SetProps) {
  const size = sizeFor(word, look, 268, 92)
  const first = staysWhole(word) ? word : capital(letters(word)[0] ?? "")
  return (
    <>
      <Block x={320} y={0} width={320} height={slideHeight} color={tone.panel} {...move("hang", 40)} />
      <div data-part="crop" style={{ left: 320 }}>
        <Big text={first} look={look} x={16} y={-62} size={430} color={tone.onPanel} whole moving="rise" at={200} />
      </div>
      <Big
        text={word}
        look={look}
        x={34}
        y={slideHeight - 40 - size}
        size={size}
        color={tone.ink}
        moving="rise"
        at={260}
        step={30}
      />
      <Block x={edge} y={38} width={42} height={42} color={tone.accent} round {...move("pop", 420)} />
    </>
  )
}

export function Equaliser({ word, look }: SetProps) {
  const each = letters(word)
  const size = sizeFor(word, look, 566, 150)
  if (staysWhole(word) || size < 34) return <Stretched word={word} look={look} />
  const waves = each.length > 5 ? 2 : 1
  const tallness = (index: number) =>
    1 + (250 / size - 1) * Math.abs(Math.sin(((index + 0.6) / each.length) * Math.PI * waves))
  return (
    <>
      <div
        data-part="big"
        style={{ left: edge - size * 0.03, top: slideHeight - 40 - size * 0.86, ...faceStyle(look, size, 0.86) }}
      >
        {each.map((letter, index) => (
          <i key={index} data-letter={index} {...move("grow", 120 + index * 60)}>
            <u
              style={{
                transform: `scaleY(${tallness(index).toFixed(2)})`,
                color: index % 3 === 1 ? tone.accent : tone.ink,
              }}
            >
              {letter}
            </u>
          </i>
        ))}
      </div>
      <Block x={edge} y={slideHeight - 34} width={measure} height={3} color={tone.ink} {...move("wide", 40)} />
    </>
  )
}

export function Stretched({ word, look }: SetProps) {
  const size = sizeFor(word, look, 566, 210)
  return (
    <div
      data-part="big"
      style={{
        left: edge,
        top: 46,
        color: tone.ink,
        transform: `scaleY(${(268 / (size * 0.95)).toFixed(2)})`,
        transformOrigin: "0 0",
        ...faceStyle(look, size, 0.95),
      }}
    >
      {pieces(word).map((each, index) => (
        <i key={index} data-letter={index} {...move("grow", 120 + index * 40)}>
          {each}
        </i>
      ))}
    </div>
  )
}

export const faced = ({ word, look }: SetProps): SetProps => ({ word, look: lookFor(look, word) })
