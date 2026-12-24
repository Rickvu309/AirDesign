import type { adminSources, AdminOverviewServices, AdminPersonServices, AdminSource } from "@airdesign/catalog"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { adminAsking, adminCopy, adminOff } from "@/copy/admin-copy"
import { adminFault, adminHealthCopy, adminLastWorked, adminTryAgain, adminUnanswered } from "@/copy/admin-health-copy"
import { cn } from "@/lib/class-names"
import { adminText } from "./admin-nav"
import { AdminPanel } from "./admin-parts"

export type AdminService<Source> = {
  readonly source: Source | { readonly state: "waiting" | "unanswered" }
  readonly again: () => void
}

type SourceState = AdminSource<unknown> | { readonly state: "waiting" | "unanswered" }

export const sourceDot: Record<SourceState["state"], string> = {
  live: "bg-positive",
  off: "border border-faint",
  unreachable: "bg-negative",
  unanswered: "bg-negative",
  waiting: "bg-faint/50",
}

export function sourceWords(source: SourceState): string {
  return adminHealthCopy.states[source.state === "unreachable" ? source.reason : source.state]
}

export type IssueLinks = ReadonlyMap<string, string>

type Served<Services> = { readonly [Name in keyof Omit<Services, "linear">]: AdminService<Services[Name]> } & {
  readonly links: IssueLinks
}
export type OverviewServices = Served<AdminOverviewServices>
export type PersonServices = Served<AdminPersonServices>

function Waiting({ name }: { name: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-3 pt-1">
      <span className="sr-only">{adminAsking(name)}</span>
      <Skeleton tone="line" className="h-4 w-3/4" />
      <Skeleton tone="line" className="h-4 w-1/2" />
      <Skeleton tone="line" className="h-4 w-2/3" />
    </div>
  )
}

function Off({ name, settings }: { name: string; settings: readonly string[] }) {
  const words = adminOff(name)
  return (
    <p className={cn(adminText.dense, "rounded-lg border border-dashed border-line p-3 leading-5")}>
      {words.before}{" "}
      {settings.map((setting, index) => (
        <span key={setting}>
          {index > 0 ? " and " : null}
          <code className="rounded-[var(--shape-swatch)] bg-muted px-1 font-mono text-[length:var(--type-caption)] text-foreground">
            {setting}
          </code>
        </span>
      ))}{" "}
      {words.after}
    </p>
  )
}

export function AdminServicePanel<Data>({
  title,
  name,
  part = name,
  service: { source, again },
  count,
  height,
  children,
}: {
  title: string
  name: (typeof adminSources)[number]
  part?: string
  service: AdminService<AdminSource<Data>>
  count?: (data: Data) => string
  height: string
  children: (data: Data) => ReactNode
}) {
  const spoken = adminCopy.sourceNames[name]
  const live = source.state === "live" ? source : undefined
  return (
    <AdminPanel
      title={title}
      steady
      count={live === undefined ? undefined : count?.(live.data)}
      tag={spoken}
      link={live?.link}
    >
      <div tabIndex={-1} className={cn(height, "outline-none")} data-service={part}>
        {source.state === "live" ? (
          children(source.data)
        ) : source.state === "off" ? (
          <Off name={spoken} settings={source.settings} />
        ) : source.state === "waiting" ? (
          <Waiting name={spoken} />
        ) : (
          <>
            <p role="status" className={adminText.dense}>
              {source.state === "unreachable"
                ? `${adminFault(name, source.reason)} ${adminLastWorked(source.worked)}`
                : adminUnanswered(name)}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="relative mt-3 max-md:after:absolute max-md:after:-inset-2"
              aria-label={adminTryAgain(name)}
              onClick={(event) => {
                event.currentTarget.closest<HTMLElement>("[data-service]")?.focus()
                again()
              }}
            >
              {adminCopy.tryAgain}
            </Button>
          </>
        )}
      </div>
    </AdminPanel>
  )
}
