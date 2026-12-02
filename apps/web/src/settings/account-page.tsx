import { useAccountProfile } from "@/account/account-profile"
import { NameForm } from "@/account/name-form"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { accountCopy } from "@/copy/account-copy"
import { productCopy } from "@/copy/product-copy"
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

  const email = loaded?.kind === "account" ? loaded.email : ""

  return (
    <SettingsPage
      tab="account"
      email={email}
      navigate={navigate}
      onSignOut={() => void signOut()}
      overlay={deleting ? <DeleteAccountDialog email={email} onCancel={() => setDeleting(false)} /> : undefined}
    >
      <Card title={accountCopy.profile}>
        {(loaded === null || loaded.kind === "account") && (
          <NameForm
            key={loaded === null ? "loading" : "account"}
            name={loaded === null ? null : (loaded.name ?? "")}
            onSave={(name) => {
              setLoaded((current) => (current?.kind === "account" ? { ...current, name } : current))
              profile?.save(name)
            }}
          />
        )}
      </Card>
      {(loaded === null || loaded.kind === "account") && (
        <Card title={settingsCopy.preferences}>
          <SlideSizeRow
            key={loaded === null ? "loading" : "account"}
            format={loaded?.format}
            onSaved={(format) =>
              setLoaded((current) => (current?.kind === "account" ? { ...current, format } : current))
            }
          />
        </Card>
      )}
      {loaded?.kind === "unavailable" ? (
        <Card title={settingsCopy.account}>
          <div role="alert" className="flex items-center justify-between gap-4">
            <span className="text-[length:var(--type-body)] leading-ui text-muted-foreground">
              {accountCopy.failed}
            </span>
            <Button type="button" variant="outline" onClick={() => void refresh()}>
              {productCopy.payTryAgain}
            </Button>
          </div>
        </Card>
      ) : (
        <AccountCard email={email} onSignOut={() => void signOut()} onDelete={() => setDeleting(email !== "")} />
      )}
    </SettingsPage>
  )
}
