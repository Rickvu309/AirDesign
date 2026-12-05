import { buttonVariants } from "@/components/ui/button"
import { sharedDeckCopy } from "@/copy/shared-deck-copy"
import { pictureDeck, sampleAssetUrl } from "@/samples/sample-slides"
import { SharedDeckPage } from "./shared-deck-page"

export const sharedDeckRoutes = {
  guestEdit: "/screens/s55-01-shared-deck-guest-can-edit",
  guestView: "/screens/s55-02-shared-deck-guest-can-view",
} as const

const owner = "Ada Lindqvist"
const deck = { name: "Annual strategy review", view: pictureDeck.doom, assetUrl: sampleAssetUrl }
const signIn = (
  <a href="/sign-in?next=%2Fs%2Fsample-deck" className={buttonVariants({ variant: "signature", size: "dialog" })}>
    {sharedDeckCopy.signIn}
  </a>
)

export const screens = {
  [sharedDeckRoutes.guestEdit]: () => (
    <SharedDeckPage {...deck} line={sharedDeckCopy.sharedToEdit(owner)} action={signIn} />
  ),
  [sharedDeckRoutes.guestView]: () => (
    <SharedDeckPage {...deck} line={sharedDeckCopy.sharedBy(owner)} action={signIn} />
  ),
}
