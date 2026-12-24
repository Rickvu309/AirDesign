import { adminDefaultPeriod, adminPeriods, type AdminPeriod } from "@airdesign/catalog"
import { Button } from "@/components/ui/button"
import { adminCopy, adminPeriodName } from "@/copy/admin-copy"

export function readAdminPeriod(search: string): AdminPeriod {
  const asked = new URLSearchParams(search).get("days")
  return adminPeriods.find((days) => String(days) === asked) ?? adminDefaultPeriod
}

export function adminPeriodAddress(path: string, days: AdminPeriod): string {
  return days === adminDefaultPeriod ? path : `${path}?days=${String(days)}`
}

export function AdminPeriodControl({ days, onDays }: { days: AdminPeriod; onDays: (days: AdminPeriod) => void }) {
  return (
    <div
      role="group"
      aria-label={adminCopy.period}
      className="flex h-9 items-center gap-1 rounded-[var(--shape-card)] border border-line bg-background p-1 max-md:h-11 max-md:w-full"
    >
      {adminPeriods.map((each) => (
        <Button
          key={each}
          type="button"
          variant="view-switch"
          size="compact"
          aria-pressed={each === days}
          onClick={() => onDays(each)}
          className="max-md:h-full max-md:flex-1"
        >
          {adminPeriodName(each)}
        </Button>
      ))}
    </div>
  )
}
