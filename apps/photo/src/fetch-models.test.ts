import { execFile } from "node:child_process"
import { createHash } from "node:crypto"
import { once } from "node:events"
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { brotliCompressSync } from "node:zlib"
import { expect, onTestFinished, test } from "vitest"

const script = fileURLToPath(new URL("../fetch-models.mjs", import.meta.url))
const model = "the model"
const sha256 = createHash("sha256").update(model).digest("hex")

async function fetchModels(named: { readonly sha256?: string; readonly bytes?: number; readonly packed?: string }) {
  const folder = mkdtempSync(path.join(tmpdir(), "photo-models-"))
  let asks = 0
  const server = createServer((_, res) => {
    asks += 1
    res.end(model)
  })
  onTestFinished(() => {
    server.close()
    rmSync(folder, { recursive: true })
  })
  await once(server.listen(0, "127.0.0.1"), "listening")
  const list = path.join(folder, "models.json")
  const from = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}/a.onnx`
  writeFileSync(list, JSON.stringify([{ file: "a.onnx", from, bytes: model.length, sha256, ...named }]))
  writeFileSync(path.join(folder, "a.br"), brotliCompressSync(model))
  const models = path.join(folder, "models")
  const run = () =>
    new Promise<{ code: number; said: string }>((resolve) => {
      execFile(process.execPath, [script, models, list], { env: {} }, (error, out, err) =>
        resolve({ code: error === null ? 0 : Number(error.code), said: out + err }),
      )
    })
  return { run, models, asks: () => asks }
}

test("a model whose bytes match is kept, and is not fetched again", async () => {
  const { run, models, asks } = await fetchModels({})
  expect((await run()).code).toBe(0)
  expect(readFileSync(path.join(models, "a.onnx"), "utf8")).toBe(model)
  expect((await run()).code).toBe(0)
  expect(asks()).toBe(1)
})

test.each([{ sha256: "0".repeat(64) }, { bytes: 3 }])(
  "a model that differs from %o is refused and not kept",
  async (named) => {
    const { run, models } = await fetchModels(named)
    const { code, said } = await run()
    expect(code).toBe(1)
    expect(said).toContain("a.onnx")
    expect(readdirSync(models)).toEqual([])
  },
)

test("a packed model beside the list is unpacked and checked, and nothing is fetched", async () => {
  const { run, models, asks } = await fetchModels({ packed: "a.br" })
  expect((await run()).code).toBe(0)
  expect(readFileSync(path.join(models, "a.onnx"), "utf8")).toBe(model)
  expect(asks()).toBe(0)
})

test("a packed model that differs from its sum is refused and not kept", async () => {
  const { run, models } = await fetchModels({ packed: "a.br", sha256: "0".repeat(64) })
  expect((await run()).code).toBe(1)
  expect(readdirSync(models)).toEqual([])
})
