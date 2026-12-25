import type { PinnedNet } from "../../platform/pinned-net.js"

export type Asked = { readonly url: URL; readonly headers: Readonly<Record<string, string>> }
type Reply = { readonly status?: number; readonly body: unknown }

const bytesOf = (body: unknown) => (body instanceof Uint8Array ? body : new TextEncoder().encode(JSON.stringify(body)))

export const fakeNet = (reply: (url: URL) => Reply, asked: Asked[] = []): PinnedNet => ({
  resolve: async () => [{ address: "93.184.216.34", family: 4 }],
  get: async (url, _at, _signal, headers = {}) => {
    asked.push({ url, headers })
    const { status = 200, body } = reply(url)
    const bytes = bytesOf(body)
    return {
      status,
      location: undefined,
      length: bytes.byteLength,
      body: (async function* () {
        yield bytes
      })(),
      cancel: () => {},
    }
  },
})
