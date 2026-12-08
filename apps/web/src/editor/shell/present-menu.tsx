import { memo, type Ref } from "react"
import { CopyIconSwap } from "@/components/ui/copy-icon-swap"
import { DropdownMenu, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { EditorIcon } from "@/components/ui/editor-icons"
import { presentCopy } from "@/copy/present-copy"
import { PresentButton } from "@/present/present-button"
import { EditorMenuAction, EditorMenuContent, EditorMenuRule } from "@/components/ui/editor-menu"
import { type PresentLinkState, usePresentLink } from "./present-link"

type Link = ReturnType<typeof usePresentLink>

export function PresentLinkItems({
  link,
}: {
  readonly link: Pick<Link, "copied" | "copy" | "off"> & { readonly state: PresentLinkState | null }
}) {
  if (link.state?.owner !== true) return null
  return (
    <>
      <EditorMenuRule />
      <DropdownMenuItem variant="editor-tall" closeOnClick={false} onClick={link.copy} data-present-copy>
        <span className="flex size-4 items-center justify-center pt-0.5">
          <CopyIconSwap copied={link.copied} />
        </span>
        <span className="flex flex-1 flex-col gap-0.5">
          <span aria-live="polite">{link.copied ? presentCopy.copied : presentCopy.copyLink}</span>
          <span className="text-xs text-[var(--shortcut)]">{presentCopy.copyHint}</span>
        </span>
      </DropdownMenuItem>
      {link.state.token === null ? null : <EditorMenuAction label={presentCopy.linkOff} onClick={link.off} />}
    </>
  )
}

export const PresentSplit = memo(function PresentSplit({
  deck,
  at,
  start,
  ref,
}: {
  readonly deck: string
  readonly at: number
  readonly start: (from: number) => void
  readonly ref?: Ref<HTMLButtonElement>
}) {
  const link = usePresentLink(deck)
  return (
    <span className="flex items-center" data-present-split>
      <PresentButton {...(ref === undefined ? {} : { ref })} className="rounded-r-none" onClick={() => start(at)} />
      <DropdownMenu modal={false} onOpenChange={(open) => open && link.load(true)}>
        <DropdownMenuTrigger
          variant="split-end"
          aria-label={presentCopy.options}
          data-present-options
          onPointerEnter={() => link.load()}
          onFocus={() => link.load()}
        >
          <EditorIcon name="chev" size={12} tone="faint" />
        </DropdownMenuTrigger>
        <EditorMenuContent side="bottom" align="end" sideOffset={10} className="w-max">
          <EditorMenuAction
            label={presentCopy.fromStart}
            shortcut={presentCopy.startKey}
            keys="F5"
            onClick={() => start(0)}
          />
          <EditorMenuAction
            label={presentCopy.fromHere}
            shortcut={presentCopy.hereKey}
            keys="Control+Enter Meta+Enter"
            onClick={() => start(at)}
          />
          <PresentLinkItems link={link} />
        </EditorMenuContent>
      </DropdownMenu>
    </span>
  )
})
