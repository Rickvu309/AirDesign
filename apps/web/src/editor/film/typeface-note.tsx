import { ActionPill } from "@/components/ui/action-pill"
import { filmCopy } from "@/copy/film-copy"
import type { useLostTypefaces } from "./use-lost-typefaces"

export function TypefaceNote({
  typefaces: { lost, trying, again },
}: {
  readonly typefaces: ReturnType<typeof useLostTypefaces>
}) {
  if (lost.length === 0) return null
  return (
    <div role="status" className="absolute inset-x-0 top-20 flex justify-center px-6">
      {trying ? (
        <ActionPill text={filmCopy.loadingTypeface(lost)} />
      ) : (
        <ActionPill text={filmCopy.lostTypeface(lost)} action={filmCopy.retry} onAct={again} />
      )}
    </div>
  )
}
