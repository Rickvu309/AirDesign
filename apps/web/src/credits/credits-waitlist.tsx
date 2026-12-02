import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, IllustratedDialogContent } from "@/components/ui/dialog"
import { creditsCopy } from "@/copy/credits-copy"
import { productCopy } from "@/copy/product-copy"
import type { useCredits } from "./use-credits"
import clouds from "./waitlist-clouds.jpg"

export function CreditsWaitlist({ state }: { state: ReturnType<typeof useCredits> }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const joined = state.waitlisted
  const loading = state.loaded === null

  return (
    <>
      <Button
        ref={trigger}
        type="button"
        variant="signature"
        aria-haspopup="dialog"
        onClick={() => {
          state.clearWaitlistError()
          setOpen(true)
        }}
      >
        {creditsCopy.add}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <IllustratedDialogContent
          image={clouds}
          title={joined ? creditsCopy.waitlistJoined : creditsCopy.waitlistTitle}
          description={
            joined ? creditsCopy.waitlistJoinedBody : loading ? creditsCopy.loading : creditsCopy.waitlistBody
          }
          finalFocus={trigger}
        >
          {state.waitlistFailed && (
            <p role="alert" className="mt-3 text-sm text-danger-text">
              {creditsCopy.waitlistFailed}
            </p>
          )}
          <Button
            type="button"
            variant={joined ? "outline" : "signature"}
            size="pill"
            className="mt-5"
            aria-busy={loading || state.joiningWaitlist}
            disabled={!joined && (loading || state.busy)}
            focusableWhenDisabled
            onClick={() => {
              if (joined) setOpen(false)
              else void state.change({ kind: "waitlist" })
            }}
          >
            {joined
              ? productCopy.close
              : state.joiningWaitlist
                ? creditsCopy.waitlistJoining
                : creditsCopy.waitlistJoin}
          </Button>
        </IllustratedDialogContent>
      </Dialog>
    </>
  )
}
