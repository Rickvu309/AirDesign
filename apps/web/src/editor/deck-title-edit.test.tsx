import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"
import { DeckTitleEdit } from "./deck-session/index"
import { productCopy } from "@/copy/product-copy"
import type { ReactNode } from "react"
import { openedAs } from "@/lib/testing/opened-as"

vi.mock("@/components/ui/editor-menu", () => ({
  EditorMenuContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))

it("offers separate rename and deck action buttons", () => {
  const markup = renderToStaticMarkup(openedAs("deck", <DeckTitleEdit title="Plan" onRename={() => undefined} />))
  expect(markup.match(/<button/g)).toHaveLength(2)
  expect(markup).toContain('aria-label="Rename deck: Plan"')
  expect(markup).toContain('aria-label="Plan actions"')
})

it("keeps a title without rename plain", async () => {
  const { DeckTitle } = await import("./slide-list/index")
  expect(renderToStaticMarkup(openedAs("deck", <DeckTitle title="Plan" />))).not.toContain("<button")
})

it("offers only Rename when Trash is unavailable", () => {
  const markup = renderToStaticMarkup(openedAs("deck", <DeckTitleEdit title="Plan" onRename={() => undefined} />))
  expect(markup).toContain(`>${productCopy.rename}<`)
  expect(markup).not.toContain(productCopy.moveToTrash)
})

it("offers Trash when its handler is available", () => {
  const markup = renderToStaticMarkup(
    openedAs("deck", <DeckTitleEdit title="Plan" onRename={() => undefined} onTrash={() => undefined} />),
  )
  expect(markup).toContain(productCopy.moveToTrash)
})

it("puts a normal deck name on its own row, still able to ellipsize", async () => {
  const { SidebarHead } = await import("./slide-list/index")
  const title = "Annual strategy review"
  const markup = renderToStaticMarkup(
    openedAs("deck", <SidebarHead title={title} homeHref="/" onRename={() => undefined} />),
  )
  expect(markup).not.toContain("minmax(0,1fr)")
  const home = markup.indexOf(`aria-label="${productCopy.goToDecks}"`)
  const name = markup.indexOf(`aria-label="Rename deck: ${title}"`)
  expect(home).toBeGreaterThan(-1)
  expect(name).toBeGreaterThan(home)
  expect(markup).not.toContain('aria-label="Grid"')
  expect(markup).toContain("truncate")
})

it("offers Make template when its handler is available", async () => {
  const { templateCopy } = await import("@/copy/template-copy")
  const without = renderToStaticMarkup(openedAs("deck", <DeckTitleEdit title="Plan" onRename={() => undefined} />))
  const offered = renderToStaticMarkup(
    openedAs("deck", <DeckTitleEdit title="Plan" onRename={() => undefined} onMakeTemplate={() => undefined} />),
  )
  expect(without).not.toContain(templateCopy.makeTemplate)
  expect(offered).toContain(`>${templateCopy.makeTemplate}<`)
})

it("marks a template deck with a pill that names its access", async () => {
  const { TemplateModePill } = await import("./slide-list/index")
  const { templateCopy } = await import("@/copy/template-copy")
  for (const access of ["restricted", "everyone", "community"] as const) {
    const markup = renderToStaticMarkup(
      openedAs("deck", <TemplateModePill access={access} onClick={() => undefined} />),
    )
    expect(markup).toContain(`data-template-badge="${access}"`)
    expect(markup).toContain(templateCopy.templateWord)
    expect(markup).toContain(templateCopy.templateStatus[access])
  }
})
