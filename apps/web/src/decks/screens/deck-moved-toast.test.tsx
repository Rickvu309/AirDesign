import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { productCopy } from "@/copy/product-copy"
import { MovedToast } from "./deck-moved-toast"

for (const name of [
  "Pricing Strategy Review",
  "Quarterly pricing strategy review for the board and every regional lead",
]) {
  it(`leads with the outcome and keeps Undo outside the title of ${name}`, () => {
    const markup = renderToStaticMarkup(<MovedToast deck={{ name, deck: "sample" }} />)
    expect(markup).toContain(productCopy.moved)
    expect(markup).toContain(`title="${name}"`)
    expect(markup).toContain(`>${name}</bdi>`)
    expect(markup.indexOf(productCopy.moved)).toBeLessThan(markup.indexOf(`>${name}<`))
    expect(markup.indexOf(`>${name}<`)).toBeLessThan(markup.indexOf("<button"))
    expect(markup).toContain(productCopy.undo)
  })
}
