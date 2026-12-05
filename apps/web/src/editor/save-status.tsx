import { saveWords, useSaveStatus, type SaveSource, type SaveStatus } from "@/editing/save-shown"

export function SaveStatusLine({ status }: { status: SaveStatus }) {
  return (
    <span role="status" data-save-status={status} className="sr-only">
      {saveWords[status]}
    </span>
  )
}

export function LiveSaveStatus({ source }: { readonly source: SaveSource }) {
  return <SaveStatusLine status={useSaveStatus(source)} />
}
