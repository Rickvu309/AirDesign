import { ActionPill } from "@/components/ui/action-pill"
import { Button } from "@/components/ui/button"
import { filmCopy } from "@/copy/film-copy"
import type { FilmPlayer } from "./use-film-player"

export function Told({ words, onRetry }: { readonly words: string; readonly onRetry?: () => void }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
      <p role="alert" className="max-w-100 text-balance text-[length:var(--type-body)] text-foreground">
        {words}
      </p>
      {onRetry === undefined ? null : (
        <Button type="button" variant="outline" onClick={onRetry}>
          {filmCopy.retry}
        </Button>
      )}
    </div>
  )
}

export function FilmTrouble({ film: { trouble, retry } }: { readonly film: FilmPlayer }) {
  if (trouble === null) return null
  if (trouble === "browser") return <Told words={filmCopy.browser} />
  if (trouble === "closed") return <Told words={filmCopy.closed} onRetry={retry} />
  return (
    <div role="alert" className="absolute inset-x-0 top-20 flex justify-center px-6 max-md:top-3">
      <ActionPill text={filmCopy[trouble]} action={filmCopy.retry} onAct={retry} />
    </div>
  )
}
