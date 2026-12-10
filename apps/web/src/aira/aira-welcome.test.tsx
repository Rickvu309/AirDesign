import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { AiraWelcome } from "@/aira/aira-welcome"
import { airaCopy } from "@/copy/aira-copy"
import { productCopy } from "@/copy/product-copy"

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
      const markup = renderToStaticMarkup(<AiraWelcome context={context} onStarter={() => undefined} />)
      expect(shownText(markup)).toEqual([productCopy.agentName, airaCopy.welcome, ...airaCopy.starters[context]])
      expect(markup.match(/<button/g)).toHaveLength(3)
    }
  })

  it("says Aira is off on this server and how it is turned on, with no starters", () => {
    const markup = renderToStaticMarkup(<AiraWelcome off onStarter={() => undefined} />)
    expect(shownText(markup)).toEqual([productCopy.agentName, `${airaCopy.offHere} ${airaCopy.offHereBody}`])
    expect(markup).not.toContain("<button")
  })

  it("says where Aira is not offered, in place of the line, and that the person can keep editing", () => {
    expect(shownText(renderToStaticMarkup(<AiraWelcome notOffered onStarter={() => undefined} />))).toEqual([
      productCopy.agentName,
      `${airaCopy.notOffered} ${airaCopy.notOfferedBody}`,
    ])
  })
})
