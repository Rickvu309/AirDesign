import { useState } from "react"
import { targetKey, type AiraMoment, type AiraTarget } from "@/aira/aira-target"

export type AiraPointing = {
  readonly moment: (target: AiraTarget) => AiraMoment | undefined
  readonly drop: () => void
  readonly sent: () => void
}

export function useTargetUntilDismissed(selection: AiraTarget | undefined, pointing?: AiraPointing) {
  const key = selection === undefined ? undefined : targetKey(selection)
  const [dismissal, setDismissal] = useState({ key, dismissed: false })
  if (dismissal.key !== key) setDismissal({ key, dismissed: false })
  const target = pointing === undefined && dismissal.key === key && dismissal.dismissed ? undefined : selection
  return {
    target,
    dismiss: pointing?.drop ?? (() => setDismissal({ key, dismissed: true })),
    pinned: () =>
      target === undefined || pointing === undefined ? target : { ...target, moment: pointing.moment(target) },
    sent: (about: AiraTarget | undefined) => {
      if (about !== undefined && targetKey(about) === key) pointing?.sent()
    },
  }
}
