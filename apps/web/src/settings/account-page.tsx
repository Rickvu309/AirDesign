import { useAccountProfile } from "@/account/account-profile"
import { NameForm } from "@/account/name-form"
import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { accountCopy } from "@/copy/account-copy"
import { DeleteAccountDialog } from "@/decks/delete-account"
import { loadAccount, type AccountLoad } from "@/account/account-load"
import { AccountCard } from "@/settings/account-card"
import { SlideSizeRow } from "@/settings/slide-size-row"
import { SettingsPage } from "@/settings/settings-page"
import { signOut } from "@/account/sign-out"
import { settingsCopy } from "@/copy/settings-copy"
import { signInAddress } from "@/account/sign-in-address"

export function AccountPage({
  navigate,
  load = loadAccount,
}: {
  navigate: (path: string) => void
  load?: () => Promise<AccountLoad>
}) {
  const profile = useAccountProfile()
  const [loaded, setLoaded] = useState<AccountLoad | null>(null)
  const [deleting, setDeleting] = useState(false)

  async function refresh() {
    const next = await load()
    if (next.kind === "signed-out") window.location.assign(signInAddress(window.location))
    else setLoaded(next)
  }

  useEffect(() => {
    void Promise.resolve().then(refresh)
  }, [])

  const account = loaded?.kind === "account" ? loaded : undefined
  const unavailable = loaded?.kind === "unavailable"
  const email = account?.email ?? ""

  return (
    <SettingsPage
      tab="account"
      email={email}
      navigate={navigate}
      onSignOut={() => void signOut()}
      overlay={deleting ? <DeleteAccountDialog email={email} onCancel={() => setDeleting(false)} /> : undefined}
    >
      <Card title={accountCopy.profile}>
        <NameForm
          key={account === undefined ? "pending" : "account"}
          name={account === undefined ? null : (account.name ?? "")}
          unavailable={unavailable}
          onSave={(name) => {
            setLoaded((current) => (current?.kind === "account" ? { ...current, name } : current))
            profile?.save(name)
          }}
        />
      </Card>
      <Card title={settingsCopy.preferences}>
        <SlideSizeRow
          key={account === undefined ? "pending" : "account"}
          format={account?.format}
          onSaved={(format) => setLoaded((current) => (current?.kind === "account" ? { ...current, format } : current))}
        />
      </Card>
      <AccountCard
        email={email}
        onSignOut={() => void signOut()}
        onDelete={() => setDeleting(email !== "")}
        onRetry={unavailable ? () => void refresh() : undefined}
      />
    </SettingsPage>
  )
}
