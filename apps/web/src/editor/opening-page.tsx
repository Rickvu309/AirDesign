import { editorCopy } from "@/copy/editor-copy"
import { NotFoundPage } from "@/decks/not-found-page"
import { GuestPage } from "./guest-page"
import type { Opening } from "./deck-session/index"

export function OpeningPage({ opening, id }: { opening: Exclude<Opening, { status: "ready" }>; id: string | null }) {
  if (opening.status === "signed-out" && id !== null) return <GuestPage id={id} />
  if (opening.status !== "loading") return <NotFoundPage kind="deck" />
  return (
    <div className="window-frame" aria-busy="true" aria-label={editorCopy.loading}>
      <div className="h-full bg-canvas" />
    </div>
  )
}
