import { useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { AgentPair, type ConsentAgent } from "@/connect/agent-pair"
import { useArmedAllow } from "@/connect/armed-allow"
import { allowNeedsMove, connectLoading, connectPermissions, signedInAccount } from "@/copy/connect-copy"

export function ApproveAgent({
  agent,
  title,
  subtitle,
  ability,
  footer,
  screenTitle,
  account = signedInAccount,
  space,
  onDeny,
  onAllow,
  onSwitch,
  approving = false,
}: {
  agent: ConsentAgent | null | undefined
  title: string
  subtitle: string
  ability: string
  footer: string
  screenTitle: string
  account?: { initials: string; name?: string; email: string } | null
  space?: { title: string; footer: string } | undefined
  onDeny?: () => void
  onAllow?: () => void
  onSwitch?: () => void
  approving?: boolean
}) {
  const armed = useArmedAllow(onAllow)
  useEffect(() => {
    document.title = screenTitle
  }, [screenTitle])

  return (
    <main className="screen-frame reflow-frame grid place-items-center px-4 py-6">
      <section className="flex w-full max-w-90 flex-col items-center gap-6">
        <AgentPair agent={agent} />
        <header className="flex w-full flex-col items-center gap-1.5 text-center">
          <h1 className="grid min-h-7 w-full items-start py-px text-balance [overflow-wrap:anywhere] text-[length:var(--type-title)] font-semibold tracking-dialog-title text-foreground [&>span]:[grid-area:1/1] [&>span]:[text-box:trim-both_cap_alphabetic]">
            {space && (
              <span className="invisible before:content-[attr(data-copy)]" aria-hidden="true" data-copy={space.title} />
            )}
            <span>{title}</span>
          </h1>
          <p className="flex min-h-[var(--space-16)] items-center justify-center text-balance [overflow-wrap:anywhere] text-[length:var(--type-dense)] text-quiet [text-box:trim-both_cap_alphabetic]">
            {subtitle}
          </p>
        </header>
        {account === null ? (
          <div className="flex min-h-14.25 w-full items-center gap-3 px-3">
            <Skeleton className="size-8 shrink-0" aria-hidden="true" />
            <p role="status" className="text-[length:var(--type-dense)] leading-ui-tight text-quiet">
              {connectLoading}
            </p>
          </div>
        ) : (
          <div className="flex min-h-14.25 w-full items-center gap-3 rounded-xl px-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-navy text-[length:var(--type-caption)] font-semibold text-white [text-box:trim-both_cap_alphabetic]">
              {account.initials}
            </span>
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
              <span className="block text-[length:var(--type-dense)] leading-ui-tight font-medium text-foreground">
                {account.name || account.email}
              </span>
              {account.name && account.name !== account.email && (
                <span className="block text-[length:var(--type-caption)] leading-4 text-quiet">{account.email}</span>
              )}
            </span>
            <button
              type="button"
              onClick={onSwitch}
              disabled={approving}
              className="relative shrink-0 disabled:pointer-events-none disabled:opacity-50 text-[length:var(--type-dense)] leading-ui-tight font-medium text-[color:var(--primary-strong)] motion-safe:enabled:active:scale-[0.97] motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)] [@media(hover:hover)_and_(pointer:fine)]:hover:text-strong-hover after:absolute after:inset-[min(0px,calc((100%-44px)/2))] after:content-[''] [text-box:trim-both_cap_alphabetic]"
            >
              Switch
            </button>
          </div>
        )}
        <div className="flex w-full flex-col gap-2.5">
          <p className="ps-1 text-[length:var(--type-caption)] leading-4 font-medium text-muted-foreground">
            {ability}
          </p>
          <ul className="flex flex-col gap-2.5">
            {connectPermissions.map((permission) => (
              <li key={permission} className="flex h-[var(--space-16)] items-center gap-2.5 ps-1">
                <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" className="shrink-0 text-faint">
                  <path
                    d="M2.92 7.29 5.54 9.92 11.08 4.38"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.02"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="text-[length:var(--type-dense)] leading-ui-tight text-foreground [text-box:trim-both_cap_alphabetic]">
                  {permission}
                </span>
              </li>
            ))}
          </ul>
        </div>
        {account === null ? (
          <div className="flex w-full gap-2" aria-hidden="true">
            <Skeleton className="h-10 flex-1" />
            <Skeleton className="h-10 flex-1" />
          </div>
        ) : (
          <div className="flex w-full gap-2">
            <Button
              type="button"
              variant="outline"
              size="consent"
              className="flex-1"
              disabled={approving}
              onClick={onDeny}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="default"
              size="consent"
              className="flex-1"
              disabled={approving}
              aria-disabled={!armed.settled || undefined}
              aria-busy={approving}
              onClick={armed.allow}
            >
              {approving ? "Allowing…" : "Allow"}
            </Button>
          </div>
        )}
        <p
          aria-live="polite"
          className="grid min-h-[1lh] w-full text-center [overflow-wrap:anywhere] text-[length:var(--type-caption)] leading-[var(--leading-body)] text-quiet [&>span]:[grid-area:1/1]"
        >
          {space && (
            <span className="invisible before:content-[attr(data-copy)]" aria-hidden="true" data-copy={space.footer} />
          )}
          <span className="invisible before:content-[attr(data-copy)]" aria-hidden="true" data-copy={allowNeedsMove} />
          <span>{armed.refused ? allowNeedsMove : footer}</span>
        </p>
      </section>
    </main>
  )
}
