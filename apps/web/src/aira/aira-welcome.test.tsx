import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { AiraWelcome } from "@/aira/aira-welcome"
import { airaCopy, airaStarters, airaFileCopy } from "@/copy/aira-copy"
import { productCopy } from "@/copy/product-copy"
import { openedAs } from "@/lib/testing/opened-as"

function shownText(markup: string): string[] {
  return markup
    .replace(/<[^>]+>/g, "\n")
    .replaceAll("&#x27;", "'")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
}

describe("Aira's welcome", () => {
  it("shows three starters for the current deck or selection", () => {
    for (const context of ["empty", "deck", "selection"] as const) {
      const markup = renderToStaticMarkup(
        openedAs("deck", <AiraWelcome context={context} onStarter={() => undefined} />),
      )
      expect(shownText(markup)).toEqual([productCopy.agentName, airaCopy.welcome, ...airaStarters.deck[context]])
      expect(markup.match(/<button/g)).toHaveLength(3)
    }
  })

  it("puts the starter the editor adds first", () => {
    const starter = { label: "Make it in every size", onPick: () => undefined }
    const markup = renderToStaticMarkup(
      openedAs("page", <AiraWelcome context="deck" starter={starter} onStarter={() => undefined} />),
    )
    expect(shownText(markup).slice(2)).toEqual([starter.label, ...airaStarters.page.deck])
  })

  it("says Aira is off on this server and how it is turned on, with no starters", () => {
    const markup = renderToStaticMarkup(openedAs("deck", <AiraWelcome off onStarter={() => undefined} />))
    expect(shownText(markup)).toEqual([productCopy.agentName, `${airaCopy.offHere} ${airaFileCopy.deck.offHereBody}`])
    expect(markup).not.toContain("<button")
  })

  it("says where Aira is not offered, in place of the line, and that the person can keep editing", () => {
    expect(
      shownText(renderToStaticMarkup(openedAs("deck", <AiraWelcome notOffered onStarter={() => undefined} />))),
    ).toEqual([productCopy.agentName, `${airaCopy.notOffered} ${airaFileCopy.deck.notOfferedBody}`])
  })
})
