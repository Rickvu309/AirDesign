import type { ShareGate } from "@airdesign/catalog"
import { useEffect, useState } from "react"
import { AirdesignMark } from "@/components/ui/airdesign-mark"
import { buttonVariants } from "@/components/ui/button"
import { shareGateCopy } from "@/copy/share-gate-copy"
import { loadShareGate } from "@/account/share-gate-load"
import { signInAddress } from "@/account/sign-in-address"

export type GateShown = ShareGate | "loading"

function signIn() {
  window.location.assign(signInAddress(window.location))
}

export function ShareGatePage({ id, onFailed = signIn }: { id: string; onFailed?: () => void }) {
  const [gate, setGate] = useState<GateShown>("loading")
  useEffect(() => {
    let live = true
    void loadShareGate(id).then((loaded) => {
      if (!live) return
      if (loaded === undefined) onFailed()
      else setGate(loaded)
    })
    return () => {
      live = false
    }
  }, [id, onFailed])
  return <ShareGateView gate={gate} signIn={signInAddress(window.location)} />
}

export function ShareGateView({ gate, signIn }: { gate: GateShown; signIn: string }) {
  if (gate === "loading")
    return <main aria-busy="true" aria-label={shareGateCopy.loading} className="min-h-dvh w-full bg-canvas" />
  const shared = gate.ok
  return (
    <main
      data-share-gate={shared ? gate.role : "closed"}
      className="flex min-h-dvh w-full flex-col items-center overflow-y-auto bg-canvas px-4 pt-[clamp(48px,14.3svh,132px)] pb-8 text-foreground"
    >
      <div className="w-full max-w-110">
        <header className="flex flex-col items-center text-center">
          <AirdesignMark size={40} />
          <h1 className="mt-5 max-w-full text-[length:var(--type-title)] leading-[1.2] font-semibold tracking-page-title wrap-anywhere">
            {shared ? gate.name : shareGateCopy.closedTitle}
          </h1>
          {shared && (
            <p className="mt-3 text-[length:var(--type-body)] leading-5 text-muted-foreground">
              {gate.owner === null ? shareGateCopy.shared : shareGateCopy.sharedBy(gate.owner)}
            </p>
          )}
        </header>
        <section className="mt-7 flex flex-col gap-4 rounded-2xl border border-transparent bg-background p-8 shadow-[0_0_0_1px_var(--black-7),0_1px_2px_var(--black-3),0_12px_32px_var(--black-4)] max-sm:p-6">
          {shared && (
            <p className="text-center text-[length:var(--type-body)] leading-5 font-medium">
              {gate.role === "can-edit" ? shareGateCopy.toEdit : shareGateCopy.toView}
            </p>
          )}
          <a
            href={signIn}
            className={buttonVariants({
              variant: "signature",
              className: "h-11 w-full text-[length:var(--type-section)]",
            })}
          >
            {shared ? shareGateCopy.signUp : shareGateCopy.signIn}
          </a>
        </section>
        {shared && (
          <div className="mt-6 flex justify-center">
            <a
              href={signIn}
              className={buttonVariants({
                variant: "link",
                className: "text-[length:var(--type-dense)] text-muted-foreground",
              })}
            >
              {shareGateCopy.logIn}
            </a>
          </div>
        )}
      </div>
    </main>
  )
}
