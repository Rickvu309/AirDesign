import { guestMediaPath } from "@airdesign/catalog"
import { deckProduct, limits } from "@airdesign/doom"
import { useEffect, useState } from "react"
import { AirdesignMark } from "@/components/ui/airdesign-mark"
import { Button, buttonVariants } from "@/components/ui/button"
import { productCopy } from "@/copy/product-copy"
import { sharedDeckCopy, sharedFileCopy } from "@/copy/shared-deck-copy"
import { reloadOnce } from "@/lib/newer-build"
import { signInAddress } from "@/account/sign-in-address"
import { readGuestDeck, type GuestDeck } from "./guest-deck"
import { SharedDeckPage } from "../viewer/index"

const hashed = /^[0-9a-f]{64}$/

function signIn() {
  window.location.assign(signInAddress(window.location))
}

function ClosedDeck({
  signIn,
  newer,
  large,
}: {
  readonly signIn: string
  readonly newer: boolean
  readonly large: boolean
}) {
  return (
    <main
      data-guest-page="closed"
      className="flex min-h-dvh w-full flex-col items-center bg-canvas px-4 pt-[clamp(48px,14.3svh,132px)] pb-8 text-center text-foreground"
    >
      <AirdesignMark size={40} />
      <h1 className="mt-5 text-2xl font-semibold tracking-page-title">
        {newer
          ? productCopy.newerVersionPage
          : large
            ? sharedDeckCopy.tooLarge(Math.round(limits.deckBytes / 1_000_000))
            : sharedDeckCopy.closedTitle}
      </h1>
      {large ? null : newer ? (
        <Button variant="signature" size="dialog" className="mt-6" onClick={() => window.location.reload()}>
          {productCopy.reload}
        </Button>
      ) : (
        <a href={signIn} className={buttonVariants({ variant: "signature", size: "dialog", className: "mt-6" })}>
          {sharedDeckCopy.signIn}
        </a>
      )}
    </main>
  )
}

const servedAsset = (id: string, card: boolean) => (asset: string) =>
  hashed.test(asset) ? guestMediaPath(id, asset, card) : undefined

export function GuestView({
  id,
  guest,
  signIn,
  assetUrl,
}: {
  readonly id: string
  readonly guest: GuestDeck | "loading"
  readonly signIn: string
  readonly assetUrl?: (asset: string) => string | undefined
}) {
  if (guest === "loading")
    return <main aria-busy="true" aria-label={sharedDeckCopy.opening} className="min-h-dvh w-full bg-canvas" />
  if (!guest.ok) return <ClosedDeck signIn={signIn} newer={guest.newer === true} large={guest.large === true} />
  const product = deckProduct(guest.view)
  const line =
    guest.role === "can-edit"
      ? sharedFileCopy[product].sharedToEdit(guest.owner)
      : guest.owner === null
        ? undefined
        : sharedFileCopy[product].sharedBy(guest.owner)
  return (
    <SharedDeckPage
      name={guest.name}
      view={guest.view}
      line={line}
      assetUrl={assetUrl ?? servedAsset(id, false)}
      copyUrl={assetUrl === undefined ? servedAsset(id, true) : undefined}
      action={
        <a href={signIn} data-guest-sign-in className={buttonVariants({ variant: "signature", size: "dialog" })}>
          {sharedDeckCopy.signIn}
        </a>
      }
    />
  )
}

export function GuestPage({ id, onFailed = signIn }: { readonly id: string; readonly onFailed?: () => void }) {
  const [guest, setGuest] = useState<GuestDeck | "loading">("loading")
  useEffect(() => {
    let live = true
    void readGuestDeck(id).then((read) => {
      if (!live) return
      if (read === undefined) onFailed()
      else if (read.ok || read.newer !== true || !reloadOnce()) setGuest(read)
    })
    return () => {
      live = false
    }
  }, [id, onFailed])
  useEffect(() => {
    if (typeof guest === "object" && guest.ok) document.title = guest.name
  }, [guest])
  return <GuestView id={id} guest={guest} signIn={signInAddress(window.location)} />
}
