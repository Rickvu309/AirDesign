import { pictureDeck, sampleAssetUrl } from "@/samples/sample-slides"
import type { GuestDeck } from "./viewer/index"
import { GuestView } from "./guest-page"

export const sharedDeckRoutes = {
  guestEdit: "/screens/s55-01-shared-deck-guest-can-edit",
  guestView: "/screens/s55-02-shared-deck-guest-can-view",
  closed: "/screens/s55-03-shared-deck-guest-closed",
} as const

const id = "sample-deck"
const signIn = "/sign-in?next=%2Fs%2Fsample-deck"
const shared = (role: "can-view" | "can-edit"): GuestDeck => ({
  ok: true,
  name: "Annual strategy review",
  owner: "Ada Lindqvist",
  role,
  view: pictureDeck.doom,
})
const shown = (guest: GuestDeck) => () => <GuestView id={id} guest={guest} signIn={signIn} assetUrl={sampleAssetUrl} />

export const screens = {
  [sharedDeckRoutes.guestEdit]: shown(shared("can-edit")),
  [sharedDeckRoutes.guestView]: shown(shared("can-view")),
  [sharedDeckRoutes.closed]: shown({ ok: false }),
}
