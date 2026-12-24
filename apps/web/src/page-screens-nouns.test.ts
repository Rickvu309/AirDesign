import type { Product } from "@airdesign/doom"
import { describe, vi } from "vitest"
import { checkScreens } from "@/testing/screen-nouns"

const opened = vi.hoisted((): { product: Product; read: boolean } => ({ product: "page", read: false }))

vi.mock("@airdesign/doom", async (original) => ({
  ...(await original<typeof import("@airdesign/doom")>()),
  deckProduct: () => {
    opened.read = true
    return opened.product
  },
}))

describe("no screen says deck or slide with a page file open", async () => {
  await checkScreens("page", opened)
})
