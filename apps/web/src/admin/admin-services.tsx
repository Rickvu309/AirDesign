import type { adminSources, AdminOverviewServices, AdminPersonServices, AdminSource } from "@airdesign/catalog"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { adminAsking, adminCopy, adminOff, adminUnreachable } from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { adminText } from "./admin-nav"
import { AdminPanel } from "./admin-parts"

export type AdminService<Source> = {
  readonly source: Source | { readonly state: "waiting" }
  readonly again: () => void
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
  service: { source, again },
  count,
  height,
  children,
}: {
  title: string
  name: (typeof adminSources)[number]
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
      <div className={height} data-service={name}>
        {source.state === "live" ? (
          children(source.data)
        ) : source.state === "off" ? (
          <Off name={spoken} settings={source.settings} />
        ) : source.state === "waiting" ? (
          <Waiting name={spoken} />
        ) : (
          <>
            <p role="status" className={adminText.dense}>
              {adminUnreachable(spoken)}
            </p>
            <Button type="button" variant="outline" size="sm" className="mt-3" onClick={again}>
              {adminCopy.tryAgain}
            </Button>
          </>
        )}
      </div>
    </AdminPanel>
  )
}
