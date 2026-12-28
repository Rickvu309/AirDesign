import { signOutRoutes } from "@airdesign/catalog"
import { signInAddress } from "@/account/sign-in-address"
import { stopMessenger } from "@/account/messenger"
import { forgetSentryPerson } from "@/account/sentry-person"

const films = "airdesign-films"
const shelf = "pieces"
const longest = 2_000
const settles = 100

const moment = (length: number) => new Promise((resolve) => setTimeout(resolve, length))

async function forgetPieces(): Promise<void> {
  const root = await navigator.storage.getDirectory()
  const held = await root.getDirectoryHandle(films)
  for (let empty = 0; empty < 2; await moment(settles)) {
    const names: string[] = []
    for await (const name of held.keys()) names.push(name)
    await Promise.allSettled(names.map((name) => held.removeEntry(name)))
    empty = names.length === 0 ? empty + 1 : 0
  }
}

async function forgetShelf(): Promise<void> {
  if (!(await indexedDB.databases()).some(({ name }) => name === films)) return
  await new Promise<void>((resolve, reject) => {
    const opening = indexedDB.open(films)
    opening.onerror = () => reject(opening.error)
    opening.onsuccess = () => {
      const database = opening.result
      const clearing = database.transaction(shelf, "readwrite")
      clearing.objectStore(shelf).clear()
      clearing.oncomplete = () => {
        database.close()
        resolve()
      }
      clearing.onabort = () => reject(clearing.error)
    }
  })
}

export function leaveWithSignOut(): (() => void) | undefined {
  if (typeof BroadcastChannel === "undefined") return undefined
  const line = new BroadcastChannel(films)
  line.onmessage = () => window.location.reload()
  const left = new AbortController()
  const open = new Promise<void>((resolve) => left.signal.addEventListener("abort", () => resolve()))
  const hold = async () => navigator.locks.request(films, { mode: "shared", signal: left.signal }, () => open)
  void hold().catch(() => undefined)
  return () => {
    line.close()
    left.abort()
  }
}

async function tabsLeft(): Promise<void> {
  const line = new BroadcastChannel(films)
  line.postMessage("signed-out")
  await navigator.locks.request(films, { signal: AbortSignal.timeout(longest) }, () => line.close())
}

export async function forgetFilms(): Promise<void> {
  const left = tabsLeft().catch(() => undefined)
  await Promise.race([left.then(() => Promise.allSettled([forgetPieces(), forgetShelf()])), moment(1.5 * longest)])
}

export async function signOut(): Promise<void> {
  const response = await fetch(signOutRoutes.session.path, { method: signOutRoutes.session.method })
  if (!response.ok) return
  stopMessenger()
  forgetSentryPerson()
  await forgetFilms()
  window.location.assign(signInAddress(window.location))
}
