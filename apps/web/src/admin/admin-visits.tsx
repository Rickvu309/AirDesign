import type { AdminPeriod, AdminVisits } from "@airdesign/catalog"
import { adminCopy, adminNoVisits, adminVisits } from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { adminText } from "./admin-nav"
import { AdminQuiet } from "./admin-parts"
import { AdminServicePanel, type OverviewServices } from "./admin-services"

type Row = { readonly name: string | null; readonly visits: number }

function VisitList({ title, rows, total }: { title: string; rows: readonly Row[]; total: number }) {
  return (
    <div className="min-w-0">
      <h3 className={cn(adminText.dense, "mb-2")}>{title}</h3>
      <ul className="flex flex-col gap-1">
        {rows.map(({ name, visits }) => (
          <li
            key={name ?? ""}
            className={cn(adminText.body, "relative flex h-7 items-center justify-between gap-3 px-2 tabular-nums")}
          >
            <span
              aria-hidden="true"
              className="absolute inset-y-0 start-0 rounded-[var(--shape-segment)] bg-blue-tint"
              style={{ width: `${total === 0 ? 0 : (visits / total) * 100}%` }}
            />
            <span
              title={name ?? undefined}
              className={cn("relative min-w-0 truncate", name === null && "text-muted-foreground")}
            >
              {name ?? adminCopy.noSite}
            </span>
            <span className="relative shrink-0">{visits}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function SiteVisits({ service, days }: { service: OverviewServices["visits"]; days: AdminPeriod }) {
  return (
    <div className="mt-3">
      <AdminServicePanel
        title={adminCopy.visitsTitle}
        name="posthog"
        part="visits"
        service={service}
        height="min-h-46 max-lg:min-h-126"
      >
        {(data: AdminVisits) =>
          data.total === 0 ? (
            <AdminQuiet>{adminNoVisits(days)}</AdminQuiet>
          ) : (
            <div className="grid grid-cols-[1fr_2fr_2fr] gap-6 max-lg:grid-cols-1">
              <div>
                <div className={adminText.figure}>{data.total}</div>
                <div className={adminText.body}>{adminVisits(days)}</div>
                <p className={cn(adminText.dense, "mt-2")}>{adminCopy.visitsNote}</p>
              </div>
              <VisitList
                title={adminCopy.visitSites}
                rows={data.sites.map(({ site, visits }) => ({ name: site, visits }))}
                total={data.total}
              />
              <VisitList
                title={adminCopy.visitPages}
                rows={data.pages.map(({ page, visits }) => ({
                  name: page === "/" ? adminCopy.homePage : page,
                  visits,
                }))}
                total={data.total}
              />
            </div>
          )
        }
      </AdminServicePanel>
    </div>
  )
}
