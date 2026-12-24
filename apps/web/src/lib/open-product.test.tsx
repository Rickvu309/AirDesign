import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { OpenProduct, useOpenProduct } from "@/lib/open-product"

const Said = () => useOpenProduct()

it("gives the words the open file's product", () => {
  expect(
    renderToStaticMarkup(
      <OpenProduct value="page">
        <Said />
      </OpenProduct>,
    ),
  ).toBe("page")
})

it("fails where no file says its product, and never falls back to a deck", () => {
  expect(() => renderToStaticMarkup(<Said />)).toThrow("Put OpenProduct around this")
})
