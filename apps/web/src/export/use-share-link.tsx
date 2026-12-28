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
    if (busy || !(await change({ access: "everyone", role: "can-view" }))) return false
    setBefore({ access: "restricted", role: share.deckLinkRole ?? "can-view" })
    return true
  }
  const copy = async () => {
    if (busy) return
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
  const isInvited = invited && isClosed
  const told: ReactNode =
    !opened && !isInvited ? null : (
      <p
        role="status"
        className="flex items-center justify-between gap-2 text-pretty text-[length:var(--type-caption)] leading-[1.45] text-muted-foreground"
      >
        {!opened ? words.invited : isVideo ? words.watched : words.viewed}
        {opened ? (
          <Button type="button" variant="outline-field" size="sm-press" onClick={() => void undo()}>
            {words.undo}
          </Button>
        ) : share.manage ? (
          <Button type="button" variant="outline-field" size="sm-press" onClick={() => void letAnyoneView()}>
            {words.offer}
          </Button>
        ) : null}
      </p>
    )
  return {
    copied,
    copy: () => void copy(),
    label: copied ? templateCopy.linkCopied : opensFirst ? words.open : templateCopy.copyLink,
    told,
  }
}
