import type { ComponentProps, CSSProperties } from "react"
import { fitText, pieces } from "@/daydream/measure"
import { lookFor, sans, tone, type Look } from "@/daydream/looks"
import { move, reel, type Move } from "@/daydream/moves"

export const slideWidth = 640
export const slideHeight = 360

export const faceStyle = (look: Look, size: number, leading: number | string = 1): CSSProperties => ({
  fontFamily: look.font,
  fontStyle: look.italic ? "italic" : "normal",
  fontWeight: look.weight,
  fontSize: size,
  lineHeight: leading,
  letterSpacing: `${String(look.tracking)}em`,
})

export function Block({
  x,
  y,
  width,
  height,
  color,
  round = false,
  ...rest
}: Omit<ComponentProps<"div">, "color"> & {
  x: number
  y: number
  width: number
  height: number
  color: string
  round?: boolean
}) {
  return (
    <div
      data-part="block"
      style={{ left: x, top: y, width, height, background: color, borderRadius: round ? "50%" : 0 }}
      {...rest}
    />
  )
}

type HeadProps = {
  text: string
  look: Look
  x: number
  y: number
  width: number
  height: number
  most: number
  color: string
  hang?: "top" | "bottom"
}

export function Head({ text, look: asked, x, y, width, height, most, color, hang = "top" }: HeadProps) {
  const look = lookFor(asked, text)
  const size = fitText(text, look, { width, height, most, least: 20 })
  const step = Math.min(22, 560 / text.length)
  const words = text.split(" ")
  const starts = words.map((_, index) => words.slice(0, index).reduce((sum, word) => sum + pieces(word).length, 0))
  const place = hang === "top" ? { top: y } : { bottom: slideHeight - y - height }
  return (
    <div
      data-part="head"
      style={{ left: x, width: width + 6, color, ...place, ...faceStyle(look, size, look.leading) }}
    >
      {words.map((word, index) => (
        <span key={index}>
          <span data-part="word">
            {pieces(word).map((each, letter) => (
              <i key={letter} {...move("key", 90 + (starts[index]! + letter) * step)}>
                {each}
              </i>
            ))}
          </span>{" "}
        </span>
      ))}
    </div>
  )
}

type BigProps = {
  text: string
  look: Look
  x: number
  y: number
  size: number
  color: string
  moving?: Move
  at?: number
  step?: number
  whole?: boolean
  style?: CSSProperties
}

export function Big({
  text,
  look,
  x,
  y,
  size,
  color,
  moving = "lift",
  at = 120,
  step = 45,
  whole = false,
  style,
}: BigProps) {
  return (
    <div data-part="big" style={{ left: x, top: y, color, ...faceStyle(lookFor(look, text), size), ...style }}>
      {(whole ? [text] : pieces(text)).map((each, index) => (
        <i key={index} data-letter={index} {...move(moving, at + index * step)}>
          {each === " " ? "\u00a0" : each}
        </i>
      ))}
    </div>
  )
}

export function Caption({ x, y, color, style, children }: ComponentProps<"div"> & { x: number; y: number }) {
  return (
    <div data-part="caption" style={{ left: x, top: y, color, fontFamily: sans, ...style }} {...move("rise", 620)}>
      {children}
    </div>
  )
}

const wheel = Array.from({ length: 20 }, (_, index) => index % 10)

type RollProps = { text: string; look: Look; x: number; y: number; size: number; at?: number; color?: string }

export function Rolling({ text, look, x, y, size, at = 450, color = tone.ink }: RollProps) {
  const figures = [...text]
  const turnAt = figures.map((_, index) => at + figures.slice(0, index).filter((each) => /\d/.test(each)).length * 90)
  return (
    <div data-part="rolling" style={{ left: x, top: y, color, ...faceStyle(look, size) }}>
      {figures.map((each, index) => {
        if (!/\d/.test(each))
          return (
            <span key={index} {...move("pop", turnAt[index]! + 200)}>
              {each}
            </span>
          )
        const stop = 10 + Number(each)
        return (
          <span key={index} data-part="wheel">
            <em>{each}</em>
            <b style={{ transform: `translateY(-${String(stop)}em)` }} {...reel(stop, turnAt[index]!)}>
              {wheel.map((digit, row) => (
                <span key={row}>{digit}</span>
              ))}
            </b>
          </span>
        )
      })}
    </div>
  )
}
