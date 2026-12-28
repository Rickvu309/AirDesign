import type { ExportFlow } from "@/export/export-flow"
import { useNewerReload } from "@/lib/newer-build"
import { noticeShown } from "./notice-shown"
import { useMediaFlush, useRebuildNotice, type EditorClient, type ThinNotice } from "../deck-session/index"

export function useEditorNotice(
  id: string,
  client: EditorClient,
  saved: ThinNotice | null,
  exporting: ExportFlow,
  busy: boolean,
) {
  const pictureRefused = useMediaFlush(id)
  const rebuild = useRebuildNotice(client)
  const stuck = useNewerReload(client, busy)
  const notice: ThinNotice | null = stuck
    ? "newer"
    : (noticeShown(saved, exporting.failed) ?? rebuild.notice ?? pictureRefused)
  const tryAgain = (failed: ThinNotice) => {
    if (failed === "newer") void client.saved().then(() => window.location.reload())
    if (failed === "block-edits-dropped") rebuild.dismiss()
    if (failed === "export-capacity") exporting.control.openDialog("export")
    if (failed === "export-failed" || failed === "export-fonts" || failed === "export-drawings") exporting.tryAgain()
  }
  return { notice, tryAgain }
}
