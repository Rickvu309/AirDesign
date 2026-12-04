import { useEffect, useState } from "react"
import { signOut } from "@/account/sign-out"
import { Button } from "@/components/ui/button"
import { BackArrowIcon } from "@/components/ui/line-icons"
import { CopyIconSwap } from "@/components/ui/copy-icon-swap"
import { templateCopy } from "@/copy/template-copy"
import { DecksShell } from "@/decks/decks-shell"
import { NotFoundPage } from "@/decks/not-found-page"
import { useShellAccount, type ShellAccount } from "@/decks/shell-account"
import { cn } from "@/lib/class-names"
import { TemplateCard, templateGrid } from "@/templates/community-page"
import {
  authorName,
  avatarTone,
  initialOf,
  listedOf,
  type ListedTemplate,
  type SlidePreview,
} from "@/templates/listed-template"
import { readCreator, useSlidePreviews } from "@/templates/template-request"
import { templatePaths } from "@/templates/template-routes"
import { useCopiedLink } from "@/templates/use-copied-link"

export type TemplateCreator = {
  readonly name: string
  readonly handle: string
  readonly bio: string | null
  readonly templates: number
  readonly uses: number
}

export function CreatorProfile({
  creator,
  published,
  previews,
  backHref,
  link,
  shell,
}: {
  readonly creator: TemplateCreator
  readonly published: readonly ListedTemplate[]
  readonly previews: ReadonlyMap<string, SlidePreview>
  readonly backHref: string
  readonly link: string
  readonly shell?: { readonly account: ShellAccount; readonly onNavigate: (path: string) => void }
}) {
  const { copied, copy } = useCopiedLink()
  const name = authorName(creator)
  const shellProps =
    shell === undefined
      ? {}
      : {
          account: shell.account,
          starred: shell.account.starred,
          onSignOut: () => void signOut(),
          onNavigate: shell.onNavigate,
        }

  return (
    <div className="screen-frame reflow-frame" data-creator-profile={creator.handle}>
      <DecksShell active="community" {...shellProps}>
        <div className="max-w-292">
          <a
            href={backHref}
            className="inline-flex items-center gap-1.5 text-[length:var(--type-dense)] text-muted-foreground hover:text-foreground"
          >
            <BackArrowIcon className="size-3.5" />
            <span>{templateCopy.backToCommunity}</span>
          </a>

          <header className="mt-5 flex items-start justify-between gap-6 border-b border-line pb-6 max-md:flex-col">
            <div className="flex items-start gap-4">
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-16 shrink-0 items-center justify-center rounded-full text-[length:var(--type-title)] font-semibold text-white outline-1 -outline-offset-1 outline-black/8",
                  avatarTone(creator.handle),
                )}
              >
                {initialOf(name)}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-[length:var(--type-title)] leading-8 font-medium tracking-page-title text-foreground">
                    {name}
                  </h1>
                  <span className="rounded-full bg-canvas px-2.5 py-0.5 text-[length:var(--type-caption)] text-quiet">
                    @{creator.handle}
                  </span>
                </div>
                {creator.bio === null || creator.bio.trim() === "" ? null : (
                  <p className="mt-1.5 max-w-140 text-pretty text-[length:var(--type-body)] leading-[var(--leading-body)] text-muted-foreground">
                    {creator.bio}
                  </p>
                )}
                <div className="mt-3 flex items-center gap-4 text-[length:var(--type-dense)] text-muted-foreground">
                  <span>
                    <strong className="font-medium text-foreground tabular-nums">
                      {templateCopy.counted(creator.templates)}
                    </strong>{" "}
                    {templateCopy.templatesWord(creator.templates)}
                  </span>
                  <span>
                    <strong className="font-medium text-foreground tabular-nums">
                      {templateCopy.counted(creator.uses)}
                    </strong>{" "}
                    {templateCopy.usesWord(creator.uses)}
                  </span>
                </div>
              </div>
            </div>

            <Button type="button" variant="outline-field" size="dense-copy" onClick={() => copy(link)}>
              <CopyIconSwap copied={copied} positiveCheck />
              <span>{copied ? templateCopy.linkCopied : templateCopy.copyProfileLink}</span>
            </Button>
          </header>

          <section className="mt-6 pb-10">
            <h2 className="text-[length:var(--type-section)] leading-5 font-medium text-foreground">
              {templateCopy.publishedTemplates}
            </h2>
            {published.length === 0 ? (
              <p className="mt-4 text-[length:var(--type-dense)] text-muted-foreground">
                {templateCopy.noPublishedTemplates}
              </p>
            ) : (
              <div className={cn("mt-4", templateGrid)}>
                {published.map((template) => (
                  <TemplateCard
                    key={template.id}
                    template={template}
                    tab="explore"
                    preview={previews.get(template.id)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </DecksShell>
    </div>
  )
}

type Loaded = { readonly creator: TemplateCreator; readonly published: readonly ListedTemplate[] }

const nothingPublished: readonly ListedTemplate[] = []

export function CreatorProfilePage({
  handle,
  navigate,
}: {
  readonly handle: string
  readonly navigate: (path: string) => void
}) {
  const account = useShellAccount()
  const [loaded, setLoaded] = useState<Loaded | "loading" | "missing">("loading")
  useEffect(() => {
    let live = true
    void readCreator(handle).then((answer) => {
      if (!live) return
      setLoaded(
        answer === undefined
          ? "missing"
          : {
              creator: answer.creator,
              published: answer.templates.map((summary) => listedOf(summary, "explore")),
            },
      )
    })
    return () => {
      live = false
    }
  }, [handle])
  const previews = useSlidePreviews(typeof loaded === "object" ? loaded.published : nothingPublished)
  if (loaded === "missing") return <NotFoundPage kind="address" />
  if (loaded === "loading") return <div className="screen-frame reflow-frame" data-creator-profile-loading />
  return (
    <CreatorProfile
      creator={loaded.creator}
      published={loaded.published}
      previews={previews}
      backHref={templatePaths.community}
      link={`${window.location.origin}${templatePaths.creator(handle)}`}
      shell={{ account, onNavigate: navigate }}
    />
  )
}
