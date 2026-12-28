export type VideoFile = { readonly blob: Blob; readonly name: string }

export function videoSender({ blob, name }: VideoFile, device: Navigator = navigator): (() => Promise<void>) | null {
  const data = { files: [new File([blob], name, { type: "video/mp4" })] }
  if (typeof device.canShare !== "function" || !device.canShare(data)) return null
  return () => device.share(data)
}

const quiet = ["AbortError", "InvalidStateError"]

export const changedMind = (reason: unknown): boolean => reason instanceof DOMException && quiet.includes(reason.name)
