import { logoRoutes } from "@airdesign/catalog"
import { useEffect, useState } from "react"
import { mediaUrl } from "@/editing/use-asset-urls"

type Shown = { readonly page: string; readonly name: string; readonly url: string }

async function pictureOf(page: string, signal: AbortSignal): Promise<string | undefined> {
  try {
    const response = await fetch(logoRoutes.site.path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ page }),
      signal,
    })
    const picture = logoRoutes.site.result(await response.json())
    if (picture === undefined) return undefined
    return mediaUrl(Uint8Array.from(atob(picture.data), (char) => char.charCodeAt(0))) ?? undefined
  } catch {
    return undefined
  }
}

export function useSitePicture(page: string | undefined) {
  const [shown, setShown] = useState<Shown>()
  useEffect(() => {
    if (page === undefined) return
    const leaving = new AbortController()
    const { signal } = leaving
    void pictureOf(page, signal).then((url) => {
      if (url === undefined) return
      signal.addEventListener("abort", () => URL.revokeObjectURL(url), { once: true })
      if (signal.aborted) URL.revokeObjectURL(url)
      else setShown({ page, name: new URL(page).hostname, url })
    })
    return () => {
      leaving.abort()
      setShown(undefined)
    }
  }, [page])
  return shown?.page === page ? shown : undefined
}
