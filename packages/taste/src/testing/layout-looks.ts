import * as doom from "@airdesign/doom"

import { styles } from "../variables/index.js"

export type LayoutLook = { readonly label: string; readonly style: string; readonly theme: doom.Theme }

const everyLook = styles.flatMap(({ id, theme, variants }) => [
  { label: id, style: id, theme, onlyColours: false },
  ...variants.map((variant) => ({
    label: `${id}/${variant.name}`,
    style: id,
    theme: variant.theme,
    onlyColours: doom.sameValue({ ...variant.theme, colors: theme.colors }, theme),
  })),
])

export const layoutLooks: readonly LayoutLook[] = everyLook.filter(({ onlyColours }) => !onlyColours)

export const recolouredLooks: readonly LayoutLook[] = everyLook.filter(({ onlyColours }) => onlyColours)

export const looksNamed = (...labels: readonly string[]): readonly LayoutLook[] =>
  labels.map((label) => {
    const look = everyLook.find((each) => each.label === label)
    if (look === undefined) throw new Error(`no look ${label}`)
    return look
  })
