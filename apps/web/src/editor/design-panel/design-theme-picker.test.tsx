import { styles } from "@airdesign/taste"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { designCopy } from "@/copy/design-copy"
import { ThemePicker } from "./design-theme-picker"
import { openedAs } from "@/lib/testing/opened-as"

const rowOf = (theme: (typeof styles)[number]["theme"]) =>
  renderToStaticMarkup(
    openedAs(
      "deck",
      <ThemePicker theme={theme} loading={false} onChoose={() => {}} values={undefined} onClearValues={() => {}} />,
    ),
  )

describe("the theme row", () => {
  it.each(styles.map((style) => [style.id, style] as const))("names a deck saved in %s by that theme", (_id, style) => {
    const row = rowOf(style.theme)
    expect(row).toContain(`title="${style.name}"`)
    expect(row.includes(designCopy.useTheme("House"))).toBe(style.id !== "house")
  })
})
