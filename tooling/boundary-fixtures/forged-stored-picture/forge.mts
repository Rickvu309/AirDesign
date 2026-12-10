import { WebAddress, imageAddress } from "../../../apps/api/src/platform/web-address.js"
import { type StoredPicture, readStoredPicture } from "../../../packages/catalog/src/stored-picture.js"

declare const body: { readonly asset: string; readonly url: string }
declare function served(sha256: StoredPicture): void
declare function fetched(url: WebAddress): void
const held = readStoredPicture(body.asset)
const address = imageAddress(body.url)

if (held !== undefined) served(held)
if (address !== null) fetched(address)
served(body.asset)
served(`brand:${body.asset}`)
served(held)
served(held ?? body.asset)
served(JSON.parse(body.asset) as string)
fetched(body.url)
fetched(new URL(body.url))
fetched(address ?? new URL(body.url))
fetched({ ...address!, url: new URL(body.url) })
fetched(new WebAddress(new URL(body.url)))
fetched({ url: new URL(body.url), href: body.url })
