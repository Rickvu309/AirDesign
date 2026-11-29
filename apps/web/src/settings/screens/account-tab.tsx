import { slideFormats, type SlideFormat } from "@airdesign/catalog"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { settingsAction } from "@/settings/settings-action"
import { AccountCard } from "@/settings/account-card"
import { PreferenceRow } from "@/settings/preference-row"
import { SettingsFrame } from "@/settings/settings-frame"
import { settingsCopy } from "@/settings/settings-sample"

const sizes = slideFormats.map((format) => ({ value: format, label: settingsCopy.slideFormats[format] }))

export function AccountTab() {
  const [format, setFormat] = useState<SlideFormat>("wide")
  return (
    <SettingsFrame tab="account">
      <Card
        title={settingsCopy.profile}
        description={settingsCopy.profileLine}
        actions={
          <Button
            type="button"
            variant="outline"
            size="dense-action"
            className={settingsAction}
            style={{ width: 52.26 }}
          >
            {settingsCopy.edit}
          </Button>
        }
      />
      <Card title={settingsCopy.preferences}>
        <PreferenceRow
          title={settingsCopy.slideSize}
          status={settingsCopy.slideSizeBody}
          value={format}
          choices={sizes}
          onPick={setFormat}
        />
      </Card>
      <AccountCard email={settingsCopy.email} />
    </SettingsFrame>
  )
}
