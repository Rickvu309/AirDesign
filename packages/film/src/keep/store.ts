export type Head = {
  readonly codec: string
  readonly width: number
  readonly height: number
  readonly description?: readonly number[] | undefined
  readonly colorSpace?: VideoColorSpaceInit | undefined
  readonly sizes: readonly number[]
  readonly keys: readonly number[]
  readonly times: readonly number[]
  readonly glanced: number
}
type Bytes = Uint8Array<ArrayBuffer>
export type Kept = { readonly head: Head; readonly packets: readonly Bytes[] }
export type Pressed = Kept & { readonly glances: readonly Bytes[] }

type SyncFile = {
  readonly truncate: (size: number) => void
  readonly write: (bytes: Bytes, options: { at: number }) => number
  readonly flush: () => void
  readonly close: () => void
}
type SyncHandle = FileSystemFileHandle & { readonly createSyncAccessHandle: () => Promise<SyncFile> }

const folder = "airdesign-films"
const shelf = "pieces"
const mostBytes = 6 * 2 ** 30
const shareOfDisk = 0.4
const mostShelved = 300

const directory = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(folder, { create: true })

let opening: Promise<IDBDatabase> | null = null

async function database(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(folder, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(shelf)
    request.onsuccess = () => {
      resolve(request.result)
    }
    request.onerror = () => {
      reject(new Error("pieces could not be opened", { cause: request.error }))
    }
  })
  return opening
}

async function asked<Value>(
  mode: IDBTransactionMode,
  ask: (store: IDBObjectStore) => IDBRequest<Value>,
): Promise<Value> {
  const store = (await database()).transaction(shelf, mode).objectStore(shelf)
  return new Promise((resolve, reject) => {
    const request = ask(store)
    request.onsuccess = () => {
      resolve(request.result)
    }
    request.onerror = () => {
      reject(new Error("pieces could not be read", { cause: request.error }))
    }
  })
}

const lengthMark = (length: number): Bytes => {
  const mark = new Uint8Array(4)
  new DataView(mark.buffer).setUint32(0, length, true)
  return mark
}

const unpacked = (bytes: Bytes): Kept | null => {
  if (bytes.length < 5) return null
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true)
  if (length === 0) return null
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))) as Head
  let at = 4 + length + head.glanced
  return { head, packets: head.sizes.map((size) => bytes.subarray(at, (at += size))) }
}

async function writeFile(key: string, mark: Bytes, rest: readonly Bytes[]) {
  const handle = await (await directory()).getFileHandle(key, { create: true })
  const file = await (handle as SyncHandle).createSyncAccessHandle()
  try {
    file.truncate(0)
    file.write(new Uint8Array(4), { at: 0 })
    let at = mark.length
    for (const chunk of rest) at += file.write(chunk, { at })
    file.flush()
    file.write(mark, { at: 0 })
    file.flush()
  } finally {
    file.close()
  }
}

async function makeRoom(spare: ReadonlySet<string>): Promise<void> {
  const { quota = mostBytes } = await navigator.storage.estimate()
  const files: { name: string; size: number; used: number }[] = []
  const held = await directory()
  for await (const [name, handle] of held.entries())
    if (handle instanceof FileSystemFileHandle) {
      const { size, lastModified } = await handle.getFile()
      files.push({ name, size, used: lastModified })
    }
  let total = files.reduce((sum, { size }) => sum + size, 0)
  for (const { name, size } of files.sort((a, b) => a.used - b.used)) {
    if (total <= Math.min(mostBytes, quota * shareOfDisk)) return
    if (spare.has(name)) continue
    await held.removeEntry(name)
    total -= size
  }
}

async function clearShelf(spare: ReadonlySet<string>): Promise<void> {
  const keys = await asked("readonly", (store) => store.getAllKeys())
  const old = keys.filter((key) => !spare.has(String(key))).slice(0, Math.max(0, keys.length - mostShelved))
  for (const key of old) await asked("readwrite", (store) => store.delete(key))
}

export const settingsOf = ({ codec, width, height, description, colorSpace }: Head): VideoDecoderConfig => ({
  codec,
  codedWidth: width,
  codedHeight: height,
  ...(description !== undefined && { description: new Uint8Array(description) }),
  ...(colorSpace !== undefined && { colorSpace }),
})

export async function keep(
  key: string,
  { head, glances, packets }: Pressed,
  spare: ReadonlySet<string>,
): Promise<void> {
  const words = new TextEncoder().encode(JSON.stringify(head))
  const mark = lengthMark(words.length)
  const rest = [words, ...glances, ...packets]
  try {
    await writeFile(key, mark, rest)
  } catch (error) {
    if (error instanceof DOMException && error.name === "QuotaExceededError") throw error
    const whole = new Uint8Array(await new Blob([mark, ...rest]).arrayBuffer())
    await asked("readwrite", (store) => store.put(whole, key))
    await clearShelf(spare)
    return
  }
  await makeRoom(spare).catch(() => undefined)
}

export async function forget(key: string): Promise<void> {
  await directory()
    .then(async (held) => held.removeEntry(key))
    .catch(() => undefined)
  await asked("readwrite", (store) => store.delete(key)).catch(() => undefined)
}

async function readKept<Value>(key: string, read: (from: Blob) => Promise<Value | null>): Promise<Value | null> {
  try {
    const found = await read(await (await (await directory()).getFileHandle(key)).getFile())
    if (found !== null) return found
  } catch {
    return shelved(key, read)
  }
  return shelved(key, read)
}

async function shelved<Value>(key: string, read: (from: Blob) => Promise<Value | null>): Promise<Value | null> {
  try {
    const bytes = await asked<Bytes | undefined>("readonly", (store) => store.get(key))
    return bytes === undefined ? null : await read(new Blob([bytes]))
  } catch {
    return null
  }
}

const bytesOf = async (from: Blob): Promise<Bytes> => new Uint8Array(await from.arrayBuffer())

export const kept = async (key: string): Promise<Kept | null> =>
  readKept(key, async (from) => unpacked(await bytesOf(from)))

async function headIn(from: Blob): Promise<{ readonly head: Head; readonly words: number } | null> {
  if (from.size < 5) return null
  const words = 4 + new DataView((await bytesOf(from.slice(0, 4))).buffer).getUint32(0, true)
  if (words === 4) return null
  return { head: JSON.parse(new TextDecoder().decode(await bytesOf(from.slice(4, words)))) as Head, words }
}

export const headOf = async (key: string): Promise<Head | null> =>
  readKept(key, async (from) => (await headIn(from))?.head ?? null)

export const glancesOf = async (key: string): Promise<Bytes | null> =>
  readKept(key, async (from) => {
    const found = await headIn(from)
    return found === null ? null : bytesOf(from.slice(found.words, found.words + found.head.glanced))
  })

export async function keptKeys(): Promise<Set<string>> {
  const keys = new Set<string>()
  try {
    for (const key of await asked("readonly", (store) => store.getAllKeys())) keys.add(String(key))
  } catch {
    keys.clear()
  }
  try {
    for await (const [name, handle] of (await directory()).entries())
      if (handle instanceof FileSystemFileHandle && (await handle.getFile()).size > 4) keys.add(name)
  } catch {
    return keys
  }
  return keys
}
