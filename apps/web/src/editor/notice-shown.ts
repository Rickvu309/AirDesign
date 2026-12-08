import type { ThinNotice } from "./deck-session/thin-notice"

export function noticeShown(saved: ThinNotice | null, exportFailed: false | "paint" | "fonts" | "capacity") {
  if (saved === "storage-failed" || exportFailed === false) return saved
  if (exportFailed === "capacity") return "export-capacity"
  return exportFailed === "fonts" ? "export-fonts" : "export-failed"
}
