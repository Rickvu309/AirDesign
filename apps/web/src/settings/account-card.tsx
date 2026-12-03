import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/class-names"
import { settingsAction } from "@/settings/settings-action"
import { accountCopy } from "@/copy/account-copy"
import { productCopy } from "@/copy/product-copy"
import { ModuleRow } from "@/settings/module-row"
import { settingsCopy } from "@/copy/settings-copy"

export function AccountCard({
  email,
  onSignOut,
  onDelete,
  onRetry,
}: {
  email: string
  onSignOut?: () => void
  onDelete?: () => void
  onRetry?: (() => void) | undefined
}) {
  return (
    <Card title={settingsCopy.account}>
      <div className="grid [&>div]:[grid-area:1/1]">
        <div className={cn("flex flex-col gap-3.5", onRetry && "invisible")}>
          <ModuleRow
            title={settingsCopy.signedIn}
            status={
              <span className="block [overflow-wrap:anywhere]" aria-hidden={email === "" || undefined}>
                {email || "\u00a0"}
              </span>
            }
            action={
              <Button
                type="button"
                variant="outline"
                size="dense-action"
                className={cn(settingsAction, "mt-0.5 self-start")}
                style={{ width: 79.84 }}
                onClick={onSignOut}
              >
                {settingsCopy.signOut}
              </Button>
            }
          />
          <ModuleRow
            title={settingsCopy.deleteAccount}
            status={accountCopy.deleteRowBody}
            action={
              <Button
                type="button"
                variant="outline"
                size="dense-action"
                className={cn(settingsAction, "text-danger-text hover:text-danger-text")}
                style={{ width: 122.75 }}
                disabled={email === ""}
                onClick={onDelete}
              >
                {settingsCopy.deleteAccount}
              </Button>
            }
          />
        </div>
        {onRetry && (
          <div role="alert" className="flex items-center justify-between gap-4 self-start">
            <span className="text-[length:var(--type-body)] leading-ui text-muted-foreground">
              {accountCopy.failed}
            </span>
            <Button type="button" variant="outline" onClick={onRetry}>
              {productCopy.payTryAgain}
            </Button>
          </div>
        )}
      </div>
    </Card>
  )
}
