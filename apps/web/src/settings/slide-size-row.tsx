import { accountRoutes, slideFormats, type SlideFormat } from "@airdesign/catalog"
import { useState } from "react"
import { settingsCopy } from "@/copy/settings-copy"
import { PreferenceRow } from "@/settings/preference-row"

const choices = slideFormats.map((format) => ({ value: format, label: settingsCopy.slideFormats[format] }))

async function saveFormat(format: SlideFormat, send: typeof fetch): Promise<boolean> {
  try {
    const response = await send(accountRoutes.format.path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ format }),
    })
    return response.ok
  } catch {
    return false
  }
}

export function SlideSizeRow({
  format,
  onSaved,
  send = fetch,
}: {
  format: SlideFormat | undefined
  onSaved: (format: SlideFormat) => void
  send?: typeof fetch
}) {
  const [picked, setPicked] = useState(format)
  const [failed, setFailed] = useState(false)
  async function pick(next: SlideFormat) {
    setPicked(next)
    setFailed(false)
    if (await saveFormat(next, send)) onSaved(next)
    else {
      setPicked(format)
      setFailed(true)
    }
  }
  return (
    <div>
      <PreferenceRow
        title={settingsCopy.slideSize}
        status={settingsCopy.slideSizeBody}
        value={picked}
        choices={choices}
        onPick={(next) => void pick(next)}
      />
      <div className="min-h-4.5">
        {failed && (
          <p role="alert" className="text-[length:var(--type-dense)] leading-ui-tight text-danger-text">
            {settingsCopy.slideSizeFailed}
          </p>
        )}
      </div>
    </div>
  )
}
