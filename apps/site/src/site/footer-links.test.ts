import { expect, it } from "vitest"

import { footerLinks } from "./footer-links"

it("links every page's footer to the open source repository", () => {
  expect(footerLinks).toContainEqual({ label: "Source code", href: "https://github.com/Rickvu309/AirDesign" })
})
