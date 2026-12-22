import * as doom from "@airdesign/doom"

import { type BlockNote, notesOf } from "../tree/index.js"
import { BlockPropertyError } from "../index.js"
import { formats, styles } from "../variables/index.js"
import { drawnBlock } from "./drawn-block.js"

type Drawn = ReturnType<typeof drawnBlock>
export type NotedDraw = {
  readonly notes: readonly BlockNote[]
  readonly refused: string | undefined
  readonly problems: Drawn["problems"]
  readonly named: Drawn["named"]
}

const nothing: Drawn = { problems: [], named: () => ({}) as ReturnType<Drawn["named"]> }

export function notedDraw(
  name: string,
  props: object,
  {
    theme = styles[0]!.theme,
    size = formats[0]!.size,
  }: { theme?: doom.Theme; size?: (typeof formats)[number]["size"] } = {},
): NotedDraw {
  let drawn = nothing
  let refused: string | undefined
  const notes = notesOf(() => {
    try {
      drawn = drawnBlock(name, props, theme, size)
    } catch (error) {
      if (!(error instanceof BlockPropertyError)) throw error
      refused = `${error.field}: ${error.message}`
    }
  })
  return { notes, refused, ...drawn }
}
