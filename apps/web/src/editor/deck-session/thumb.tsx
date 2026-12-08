import type * as doom from "@airdesign/doom"
import { DoomSlide } from "@airdesign/render"

export function Thumb(props: {
  readonly view: doom.Doom
  readonly slide: doom.NodeId
  readonly width: number
  readonly assetUrl: (asset: string) => string | undefined
}) {
  return <DoomSlide doom={props.view} slide={props.slide} width={props.width} assetUrl={props.assetUrl} />
}
