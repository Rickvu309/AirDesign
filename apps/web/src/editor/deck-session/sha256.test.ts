import { expect, it } from "vitest"
import { sha256 } from "./sha256"

it("names bytes of every block length as the browser's own SHA-256 does", async () => {
  for (const length of [0, 1, 55, 56, 63, 64, 65, 119, 120, 487_331]) {
    const bytes = Uint8Array.from({ length }, (_, at) => (at * 31 + (at >> 7)) & 255)
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
    expect(sha256(bytes)).toBe([...digest].map((byte) => byte.toString(16).padStart(2, "0")).join(""))
  }
})
