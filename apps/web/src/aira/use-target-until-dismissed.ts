import { useState } from "react"
import { targetKey, type AiraTarget } from "@/aira/aira-target"

export function useTargetUntilDismissed(selection: AiraTarget | undefined) {
  const key = selection === undefined ? undefined : targetKey(selection)
  const [dismissal, setDismissal] = useState({ key, dismissed: false })
  if (dismissal.key !== key) setDismissal({ key, dismissed: false })
  return {
    target: dismissal.key === key && dismissal.dismissed ? undefined : selection,
    dismiss: () => setDismissal({ key, dismissed: true }),
  }
}
