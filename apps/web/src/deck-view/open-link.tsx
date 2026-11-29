import type { MouseEvent } from "react"
import { buttonVariants } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { deckViewCopy } from "@/copy/deck-view-copy"

type OpenLinkHost = ((url: string) => void) | undefined

export function opener(openLink: OpenLinkHost) {
  if (openLink === undefined) return undefined
  return (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    openLink(event.currentTarget.href)
  }
}

export function OpenLink({
  href,
  openLink,
  className,
}: {
  readonly href: string
  readonly openLink: OpenLinkHost
  readonly className?: string
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={deckViewCopy.openInAirDesign}
      title={deckViewCopy.openInAirDesign}
      className={buttonVariants({ variant: "ghost", size: "icon", className: className ?? "size-7" })}
      onClick={opener(openLink)}
    >
      <EditorIcon name="arrowUpRight" strokeWidth={2} />
    </a>
  )
}
