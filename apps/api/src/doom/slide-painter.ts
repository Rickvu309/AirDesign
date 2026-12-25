import * as doom from "@airdesign/doom"

const colorEmoji = /\p{Emoji_Presentation}|\p{Emoji}\ufe0f|\ufe0f?\u20e3/u

type Drawn = {
  readonly fills?: readonly doom.Paint[]
  readonly strokes?: readonly doom.Paint[]
  readonly effects?: readonly { readonly kind: string }[]
  readonly text?: { readonly chars: string }
}

export function painterFor(fold: doom.Doom, slide: doom.NodeId): "server" | "both" | "tab" {
  const nodes = [fold.nodes.get(slide), ...doom.descendantsOf(fold, slide)] as readonly (Drawn | undefined)[]
  if (
    nodes.some(
      (node) =>
        node?.effects?.some(({ kind }) => kind === "backgroundBlur") === true ||
        colorEmoji.test(node?.text?.chars ?? ""),
    )
  )
    return "tab"
  const photo = (paints: readonly doom.Paint[] = []) => paints.some(({ kind }) => kind === "image")
  return nodes.some((node) => photo(node?.fills) || photo(node?.strokes)) ? "both" : "server"
}
