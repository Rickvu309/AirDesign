import { expect, it } from "vitest"
import { drawnWithoutCard } from "./theatre"

const drawnBy = (name: string | null) =>
  ({
    getExtension: () => (name === null ? null : { UNMASKED_RENDERER_WEBGL: 1 }),
    getParameter: () => name,
  }) as unknown as WebGL2RenderingContext

it.each([
  "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)",
  "llvmpipe (LLVM 15.0.7, 256 bits)",
  "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "Apple Software Renderer",
])("knows %s draws without a graphics card", (name) => {
  expect(drawnWithoutCard(drawnBy(name))).toBe(true)
})

it.each([
  "ANGLE (Apple, ANGLE Metal Renderer: Apple M3, Unspecified Version)",
  "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)",
  "AMD Radeon Graphics (radeonsi, renoir, LLVM 15.0.7, DRM 3.49)",
  "Mali-G78",
  null,
])("lets the show play on %s", (name) => {
  expect(drawnWithoutCard(drawnBy(name))).toBe(false)
})
