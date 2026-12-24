import * as doom from "@airdesign/doom"
import { productFormats } from "@airdesign/taste"
import { editorCopy } from "@/copy/editor-copy"
import type { Bounds } from "@/editing/slide-geometry"
import { ScreenSized, screenLine } from "./screen-sized"

const word = { width: 24 + editorCopy.coveredByApp.length * 5.4, height: 18, inset: 20 }

function coveredBands(view: doom.Doom) {
  const { size } = doom.deckOf(view)
  const format = productFormats[doom.deckProduct(view)].find((each) => each.size.w === size.w && each.size.h === size.h)
  if (format?.safe === undefined) return []
  const { top, bottom } = format.safe
  return [
    { name: "top", top: 0, bottom: top, line: top, outer: 0, inward: 1 },
    { name: "bottom", top: size.h - bottom, bottom: size.h, line: size.h - bottom, outer: size.h, inward: -1 },
  ]
}

export function CoverGuide({
  view,
  layers,
  changing,
  scale,
}: {
  readonly view: doom.Doom
  readonly layers: readonly Bounds[]
  readonly changing: boolean
  readonly scale: number
}) {
  const width = doom.deckOf(view).size.w
  return coveredBands(view).map((band) => {
    const reached = layers.some(
      ({ left, top, right, bottom }) =>
        right > 0 &&
        left < width &&
        bottom > band.top &&
        top < band.bottom &&
        !(left <= 0 && right >= width && top <= band.top && bottom >= band.bottom),
    )
    if (!changing && !reached) return null
    const line = { x1: 0, x2: width * scale, y1: band.line * scale, y2: band.line * scale }
    return (
      <g key={band.name}>
        {reached && changing ? (
          <rect
            data-cover-wash={band.name}
            y={band.top * scale}
            width={width * scale}
            height={(band.bottom - band.top) * scale}
            fill="var(--faint)"
            fillOpacity={0.24}
            className="motion-safe:[transition:opacity_var(--ease-micro)] motion-safe:starting:opacity-0"
          />
        ) : null}
        <g data-cover-line={band.name} shapeRendering="crispEdges" style={screenLine(1)}>
          <line {...line} stroke="var(--white-80)" />
          <line {...line} stroke="var(--quiet)" style={{ strokeDasharray: "var(--guide-dash)" }} />
        </g>
        {reached ? (
          <ScreenSized at={{ x: (width * scale) / 2, y: band.outer * scale }}>
            <g transform={`translate(0 ${String(band.inward * word.inset)})`}>
              <rect
                x={-word.width / 2}
                y={-word.height / 2}
                width={word.width}
                height={word.height}
                rx={2}
                fill="var(--quiet)"
              />
              <text y={4} textAnchor="middle" fontSize={11} fill="var(--guide-label-text)">
                {editorCopy.coveredByApp}
              </text>
            </g>
          </ScreenSized>
        ) : null}
      </g>
    )
  })
}
