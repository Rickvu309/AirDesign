import * as doom from "@airdesign/doom"
import { memo, useId, type CSSProperties, type ReactNode } from "react"
import { IconArt } from "./icon-art.js"
import { iconNodes } from "./icon-nodes.js"
import { InnerShadowFilter } from "./inner-shadow.js"
import { effectLook, type ShadowFrom } from "./node-effects.js"
import { type AssetUrl, PaintLayers } from "./node-fills.js"
import { MaskedChildren } from "./mask-layers.js"
import { outlineOf } from "./node-outline.js"
import { NodeStrokes } from "./node-strokes.js"
import { TextLines } from "./node-text.js"

type Resolved = doom.Resolved

export type NodeHost = { readonly id: string; readonly render: (node: Resolved) => ReactNode }

export const holds = (node: Resolved, id: string): boolean =>
  node.id === id || node.children.some((child) => holds(child, id))

const fill: CSSProperties = { position: "absolute", inset: 0 }

function flipOf(box: Resolved["box"]): string | undefined {
  return box.flipH || box.flipV ? `scale(${box.flipH ? -1 : 1}, ${box.flipV ? -1 : 1})` : undefined
}

const labelWidth = 283
const labelHeight = 71
const labelSize = 28
const labelInset = 14

function WaitingLabel({ text }: { readonly text: string }) {
  return (
    <div
      data-unshown-label
      style={{
        ...fill,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: labelInset,
        textAlign: "center",
        fontFamily: "var(--font-sans)",
        fontSize: labelSize,
        lineHeight: 1.3,
        color: "var(--placeholder-prompt)",
        pointerEvents: "none",
        userSelect: "none",
      }}
    >
      {text}
    </div>
  )
}

export const NodeArt = memo(function NodeArt({
  node,
  assetUrl,
  waiting,
  host,
  iconsReady,
}: {
  readonly node: Resolved
  readonly assetUrl: AssetUrl
  readonly waiting?: string
  readonly host?: NodeHost | undefined
  readonly iconsReady?: boolean | undefined
}) {
  const { box, geometry } = node
  const boxy = geometry === null || geometry.kind === "rect" || geometry.kind === "ellipse"
  const outline = outlineOf(node)
  const onlyFill = node.fills.length === 1 ? node.fills[0] : undefined
  const pathFill = geometry?.kind === "path" && onlyFill?.kind === "solid" ? onlyFill : undefined
  const seamStroke = geometry?.kind === "path" && geometry.fillStroke && node.opacity === 1 && pathFill?.opacity === 1
  const painted = node.fills.length > 0 && geometry?.kind !== "line" && geometry?.kind !== "icon"
  const typing = host?.id === node.id && node.text !== null
  const from: ShadowFrom = painted ? (boxy ? "box" : "outline") : typing ? "typing" : "contents"
  const filterId = useId()
  const look = effectLook(node.effects, from, `inner-shadow${filterId.replace(/[^\w-]/g, "-")}`)
  const round = geometry?.kind === "ellipse" ? "50%" : node.radius.map((corner) => `${String(corner)}px`).join(" ")
  const clipped = !boxy && outline.fill !== null ? `path("${outline.fill}")` : undefined
  const icon = geometry?.kind === "icon" ? iconNodes(geometry.name) : undefined
  const missing =
    waiting !== undefined && node.fills.some((paint) => paint.kind === "image" && assetUrl(paint.asset) === undefined)
  const unshown = missing && box.w >= labelWidth && box.h >= labelHeight
  const text = node.text === null ? null : <TextLines lines={node.text.lines} />
  return (
    <div
      data-node={node.id}
      data-geometry={geometry?.kind ?? "frame"}
      style={{
        position: "absolute",
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        pointerEvents: "none",
        ...(node.opacity === 1 ? {} : { opacity: node.opacity }),
        ...(box.rotation === 0 ? {} : { transform: `rotate(${String(box.rotation)}deg)` }),
        ...(look.wholeFilter === undefined ? {} : { filter: look.wholeFilter }),
        ...(look.textShadow === undefined ? {} : { textShadow: look.textShadow }),
      }}
    >
      {look.inner === undefined ? null : <InnerShadowFilter inner={look.inner} />}
      <div style={{ ...fill, ...(flipOf(box) === undefined ? {} : { transform: flipOf(box) }) }}>
        {painted || missing ? (
          <div style={{ ...fill, ...(look.bodyFilter === undefined ? {} : { filter: look.bodyFilter }) }}>
            {pathFill !== undefined && geometry?.kind === "path" ? (
              <>
                {look.backdrop === undefined ? null : (
                  <div style={{ ...fill, clipPath: clipped, backdropFilter: look.backdrop }} />
                )}
                <svg
                  data-body=""
                  width={box.w}
                  height={box.h}
                  style={{ ...fill, overflow: seamStroke ? "visible" : "hidden" }}
                >
                  <path
                    d={geometry.d}
                    fill={pathFill.color}
                    fillOpacity={pathFill.opacity === 1 ? undefined : pathFill.opacity}
                    {...(seamStroke ? { stroke: pathFill.color, strokeWidth: 2, strokeLinejoin: "round" } : {})}
                  />
                </svg>
              </>
            ) : (
              <div
                data-body=""
                style={{
                  ...fill,
                  overflow: "hidden",
                  ...(missing ? { background: "var(--line)" } : {}),
                  ...(boxy ? { borderRadius: round } : { clipPath: clipped }),
                  ...(look.boxShadow === undefined ? {} : { boxShadow: look.boxShadow }),
                  ...(look.backdrop === undefined ? {} : { backdropFilter: look.backdrop }),
                }}
              >
                <PaintLayers fills={node.fills} assetUrl={assetUrl} />
              </div>
            )}
          </div>
        ) : null}
        {geometry?.kind === "icon" ? (
          icon === undefined ? null : (
            <IconArt node={node} artwork={icon} />
          )
        ) : (
          <NodeStrokes node={node} outline={outline} />
        )}
      </div>
      {unshown ? <WaitingLabel text={waiting} /> : null}
      {(host?.id === node.id ? host.render(node) : null) ??
        (node.text?.overflow === "clip" ? <div style={{ ...fill, overflow: "clip" }}>{text}</div> : text)}
      {node.children.length === 0 ? null : (
        <div
          style={{
            ...fill,
            ...(box.fit === undefined ? {} : { left: -box.fit.origin.x, top: -box.fit.origin.y }),
            ...(node.clip ? { overflow: "hidden", borderRadius: round } : {}),
          }}
        >
          <MaskedChildren
            nodes={node.children}
            render={(child) => (
              <NodeArt
                key={child.id}
                node={child}
                assetUrl={assetUrl}
                {...(waiting === undefined ? {} : { waiting })}
                host={host !== undefined && holds(child, host.id) ? host : undefined}
                iconsReady={iconsReady}
              />
            )}
          />
        </div>
      )}
    </div>
  )
})
