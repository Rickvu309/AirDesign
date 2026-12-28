import type { ExportFlow } from "@/export/export-flow"
import type { ThinNotice } from "../deck-session/index"

export function noticeShown(saved: ThinNotice | null, exportFailed: ExportFlow["failed"]) {
  if (saved === "storage-failed" || exportFailed === false) return saved
  if (exportFailed === "capacity") return "export-capacity"
  if (exportFailed === "drawings") return "export-drawings"
  return exportFailed === "fonts" ? "export-fonts" : "export-failed"
}
