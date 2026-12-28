import { type ReactNode, useState } from "react"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { templateCopy } from "@/copy/template-copy"
import type { DeckLink, ShareActions, ShareState } from "@/export/share-state"
import { useOpenProduct } from "@/lib/open-product"

const shownFor = 1800
const words = templateCopy.closedLink

export function useShareLink(share: ShareState, { setLink }: Pick<ShareActions, "setLink">) {
  const isVideo = useOpenProduct() === "motion"
  const isClosed = share.mode === "deck" && share.access === "restricted"
  const opensFirst = isVideo && isClosed && share.manage
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)
  const [before, setBefore] = useState<DeckLink | null>(null)
  const [invited, setInvited] = useState(false)

  const show = () => {
    setCopied(true)
    window.setTimeout(() => setCopied(false), shownFor)
  }
  const change = async (link: DeckLink) => {
    setBusy(true)
    const changed = await setLink(link)
    setBusy(false)
    return changed
  }
  const letAnyoneView = async () => {
    if (busy) return false
    const isOpen = await change({ access: "everyone", role: "can-view" })
    setBefore(isOpen ? { access: "restricted", role: share.deckLinkRole ?? "can-view" } : null)
    setInvited(false)
    return isOpen
  }
  const copy = async () => {
    if (busy && opensFirst) return
    try {
      if (navigator.clipboard === undefined) throw new Error(templateCopy.copyFailed)
      await navigator.clipboard.writeText(share.linkUrl)
    } catch {
      toast.refusal(templateCopy.copyFailed)
      return
    }
    if (opensFirst && !(await letAnyoneView())) return
    setInvited(isClosed && !opensFirst)
    show()
  }
  const undo = async () => {
    if (busy || before === null || !(await change(before))) return
    setBefore(null)
    setCopied(false)
  }

  const opened = before !== null && share.access === "everyone" && share.deckLinkRole === "can-view"
  if (before !== null && !busy && !opened) setBefore(null)
  if (invited && !isClosed) setInvited(false)
  const offered = opened
    ? isVideo
      ? { label: words.undo, press: undo }
      : undefined
    : share.manage
      ? { label: words.offer, press: letAnyoneView }
      : undefined
  const told: ReactNode =
    !opened && !invited ? null : (
      <div className="flex items-center justify-between gap-2 text-pretty text-[length:var(--type-caption)] leading-[1.45] text-muted-foreground">
        {opened ? (isVideo ? words.watched : words.viewed) : words.invited}
        {offered === undefined ? null : (
          <Button type="button" variant="outline-field" size="sm-press" onClick={() => void offered.press()}>
            {offered.label}
          </Button>
        )}
      </div>
    )
  return {
    copied,
    copy: () => void copy(),
    label: copied ? templateCopy.linkCopied : opensFirst ? words.open : templateCopy.copyLink,
    told,
  }
}
