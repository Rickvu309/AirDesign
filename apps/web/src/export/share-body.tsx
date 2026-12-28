import * as doom from "@airdesign/doom"
import { DoomSlide } from "@airdesign/render"
import { LayoutTemplate, X } from "lucide-react"
import { useState, type FormEvent, type ReactNode, type RefObject } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { type GeneralAccess, templateCopy, templateFileCopy } from "@/copy/template-copy"
import {
  AccessChoices,
  DeckRoleSelect,
  PersonAvatar,
  TagChips,
  deckAccessItems,
  deckRoleLabels,
  personName,
  templateAccessItems,
} from "@/export/share-controls"
import { CopyIconSwap } from "@/components/ui/copy-icon-swap"
import { emailShape } from "@/export/share-limits"
import type { ShareActions, ShareState } from "@/export/share-state"
import { useShareLink } from "@/export/use-share-link"
import { pictureWidth } from "@/editing/picture-width"
import { cn } from "@/lib/class-names"
import { useOpenProduct } from "@/lib/open-product"

export function ShareBody({
  share,
  actions,
  view,
  firstSlide,
  primaryButton,
  canMakeTemplate,
  onMakingStep,
  onClose,
  first,
}: {
  readonly share: ShareState
  readonly actions: ShareActions
  readonly view?: doom.Doom
  readonly firstSlide?: doom.NodeId
  readonly primaryButton: RefObject<HTMLButtonElement | null>
  readonly canMakeTemplate: boolean
  readonly onMakingStep: () => void
  readonly onClose: () => void
  readonly first?: ReactNode
}) {
  const product = useOpenProduct()
  const [staged, setStaged] = useState<GeneralAccess | null>(null)
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteError, setInviteError] = useState<string | null>(null)
  const [listingTitle, setListingTitle] = useState(share.name)
  const [description, setDescription] = useState(share.description)
  const [tags, setTags] = useState<readonly string[]>(share.tags)
  const { copied, copy: copyLink, label, told } = useShareLink(share, actions)
  const [publishing, setPublishing] = useState(false)
  const size = view === undefined ? undefined : doom.deckOf(view).size
  const listingWidth = size === undefined ? 0 : pictureWidth(112, size)
  const isTemplate = share.mode === "template"
  const access = staged ?? share.access
  const deckAccess: "restricted" | "everyone" = access === "restricted" ? "restricted" : "everyone"
  const manage = share.manage
  const linkFirst = first !== undefined && !isTemplate
  const copyLabel = (
    <>
      <CopyIconSwap copied={copied} />
      <span>{label}</span>
    </>
  )

  const submitInvite = (event: FormEvent) => {
    event.preventDefault()
    const normalized = inviteEmail.trim().toLowerCase()
    if (normalized === "" || !emailShape.test(normalized)) {
      setInviteError(templateCopy.inviteEmailInvalid)
      return
    }
    setInviteError(null)
    if (!share.people.some((person) => person.email?.toLowerCase() === normalized)) actions.invite(normalized)
    setInviteEmail("")
  }

  const chooseAccess = (next: GeneralAccess) => {
    if (next === "community") {
      setStaged(share.access === "community" ? null : "community")
      return
    }
    setStaged(null)
    if (next !== share.access) actions.setAccess(next)
  }

  const publish = (run: () => Promise<boolean>, closes: boolean) => {
    if (publishing) return
    setPublishing(true)
    void run().then((published) => {
      setPublishing(false)
      if (!published) return
      setStaged(null)
      if (closes) onClose()
    })
  }

  const people = manage ? share.people : share.people.filter((person) => person.name !== undefined)

  return (
    <div>
      {first}
      {linkFirst ? (
        <div className="flex flex-col border-b border-line px-5 pb-4">
          <Button
            ref={primaryButton}
            type="button"
            variant="outline-field"
            size="dialog-press"
            className="h-12 w-full"
            onClick={copyLink}
          >
            {copyLabel}
          </Button>
          <div role="status" className="not-empty:mt-2">
            {told}
          </div>
        </div>
      ) : null}
      <div
        className={cn(
          "flex flex-col gap-5 overflow-y-auto overscroll-contain px-5 py-5",
          canMakeTemplate && told !== null ? "max-h-[calc(72dvh-3.5rem)]" : "max-h-[var(--share-room,72dvh)]",
        )}
      >
        {isTemplate && share.unpublished === true ? (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-blue-tint px-3.5 py-2.5">
            <span className="text-[length:var(--type-dense)] font-medium text-tint-text">
              {templateCopy.unpublishedChanges}
            </span>
            <Button
              type="button"
              variant="signature"
              size="sm-press"
              disabled={publishing}
              onClick={() => publish(actions.update, false)}
            >
              {templateCopy.updatePublished}
            </Button>
          </div>
        ) : null}

        {manage ? (
          <form noValidate onSubmit={submitInvite} className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <Input
                type="email"
                value={inviteEmail}
                onChange={(event) => {
                  setInviteEmail(event.currentTarget.value)
                  if (inviteError !== null) setInviteError(null)
                }}
                placeholder={templateCopy.invitePlaceholder}
                aria-label={templateCopy.invitePlaceholder}
                aria-invalid={inviteError !== null}
                variant="invite"
                className="flex-1"
              />
              <Button type="submit" variant="outline-field" size="dialog-press">
                {templateCopy.invite}
              </Button>
            </div>
            {inviteError === null ? null : (
              <p role="alert" className="text-[length:var(--type-caption)] text-danger-text">
                {inviteError}
              </p>
            )}
          </form>
        ) : null}

        <div>
          <p className="mb-2.5 text-[length:var(--type-caption)] font-medium text-muted-foreground">
            {templateCopy.peopleWithAccess}
          </p>
          <ul className="flex flex-col gap-2.5">
            {people.map((person) => (
              <li key={person.key} className="flex items-center gap-2.5" data-shared-person={person.role}>
                <PersonAvatar person={person} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[length:var(--type-dense)] leading-4.5 font-medium text-foreground">
                    {personName(person)}
                  </p>
                  {person.role === "invited" ? (
                    <p className="truncate text-[length:var(--type-caption)] leading-4 text-muted-foreground">
                      {templateCopy.invitedHint}
                    </p>
                  ) : person.email !== undefined && person.name !== undefined ? (
                    <p className="truncate text-[length:var(--type-caption)] leading-4 text-muted-foreground">
                      {person.email}
                    </p>
                  ) : null}
                </div>
                {person.role === "owner" ? (
                  <span className="pr-2 text-[length:var(--type-caption)] text-muted-foreground">
                    {templateCopy.ownerRole}
                  </span>
                ) : !manage ? (
                  <span className="pr-2 text-[length:var(--type-caption)] text-muted-foreground">
                    {person.role === "can-view" || person.role === "can-edit"
                      ? deckRoleLabels[person.role]
                      : templateCopy.canUseRole}
                  </span>
                ) : !isTemplate && (person.role === "can-view" || person.role === "can-edit") ? (
                  <DeckRoleSelect
                    value={person.role}
                    label={templateCopy.permissionFor(personName(person))}
                    onRole={(nextRole) => {
                      if (person.email !== undefined) actions.setRole(person.email, nextRole)
                    }}
                    onRemove={() => {
                      if (person.email !== undefined) actions.remove(person.email)
                    }}
                  />
                ) : (
                  <div className="flex items-center gap-1.5">
                    {person.role === "invited" ? (
                      <span className="rounded-full bg-canvas px-2 py-0.5 text-[length:var(--type-caption)] leading-4 text-quiet">
                        {templateCopy.invitedBadge}
                      </span>
                    ) : (
                      <span className="text-[length:var(--type-caption)] text-muted-foreground">
                        {templateCopy.canUseRole}
                      </span>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      aria-label={templateCopy.removePerson(personName(person))}
                      onClick={() => {
                        if (person.email !== undefined) actions.remove(person.email)
                      }}
                    >
                      <X className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="mb-2 text-[length:var(--type-caption)] font-medium text-muted-foreground">
            {templateCopy.generalAccess}
          </p>
          {isTemplate ? (
            <>
              <AccessChoices
                items={templateAccessItems}
                chosen={access}
                labels={templateCopy.accessLabels}
                columns="grid-cols-3"
                disabled={!manage}
                onChoose={chooseAccess}
              />
              <p className="mt-2 text-pretty text-[length:var(--type-caption)] leading-[1.45] text-muted-foreground">
                {templateCopy.accessDescriptions[access]}
              </p>
            </>
          ) : (
            <>
              <AccessChoices
                items={deckAccessItems}
                chosen={deckAccess}
                labels={templateCopy.deckAccessLabels}
                columns="grid-cols-2"
                disabled={!manage}
                onChoose={chooseAccess}
              />
              <div className="mt-2 flex min-h-7 items-center justify-between gap-2">
                <p className="text-pretty text-[length:var(--type-caption)] leading-[1.45] text-muted-foreground">
                  {
                    (manage ? templateFileCopy[product].accessDescriptions : templateFileCopy[product].accessSeen)[
                      deckAccess
                    ]
                  }
                </p>
                {deckAccess === "everyone" && manage ? (
                  <DeckRoleSelect
                    value={share.deckLinkRole ?? "can-view"}
                    label={templateCopy.linkPermission}
                    onRole={actions.setLinkRole}
                  />
                ) : deckAccess === "everyone" ? (
                  <span className="pr-2 text-[length:var(--type-caption)] text-muted-foreground">
                    {deckRoleLabels[share.deckLinkRole ?? "can-view"]}
                  </span>
                ) : null}
              </div>
            </>
          )}

          {isTemplate && access === "community" ? (
            <div
              className="mt-3.5 rounded-2xl border border-transparent bg-white p-2.5 shadow-[var(--shadow-listing)]"
              data-community-listing
            >
              <div className="flex items-start gap-3">
                {view !== undefined && firstSlide !== undefined ? (
                  <div
                    className="shrink-0 overflow-hidden rounded-[var(--shape-control)] bg-white outline-1 -outline-offset-1 outline-black/10"
                    style={{ width: listingWidth }}
                  >
                    <DoomSlide doom={view} slide={firstSlide} width={listingWidth} />
                  </div>
                ) : null}
                <div className="min-w-0 flex-1 pr-0.5">
                  <Input
                    variant="inline"
                    type="text"
                    aria-label={templateCopy.templateTitle}
                    value={listingTitle}
                    maxLength={100}
                    onChange={(event) => setListingTitle(event.currentTarget.value)}
                    className="-mx-1.5 w-[calc(100%+0.75rem)]"
                  />
                  <textarea
                    aria-label={templateCopy.communityPreviewLabel}
                    rows={2}
                    value={description}
                    maxLength={500}
                    placeholder={templateCopy.descriptionPlaceholder}
                    onChange={(event) => setDescription(event.currentTarget.value)}
                    className="-mx-1.5 mt-0.5 w-[calc(100%+0.75rem)] resize-none rounded-md bg-transparent px-1.5 py-0.5 text-[length:var(--type-caption)] leading-[1.45] text-muted-foreground outline-none transition-colors duration-150 placeholder:text-faint hover:bg-canvas/80 focus-visible:bg-canvas focus-visible:text-foreground"
                  />
                </div>
              </div>
              <TagChips tags={tags} onTags={setTags} />
            </div>
          ) : null}
        </div>
      </div>

      {canMakeTemplate ? (
        <div role="status" className="border-line not-empty:border-t not-empty:px-5 not-empty:py-3">
          {told}
        </div>
      ) : null}
      {linkFirst && !canMakeTemplate ? null : (
        <div
          className={cn(
            "flex h-15 items-center gap-3 border-t border-line px-5",
            told === null && (isTemplate || !canMakeTemplate) ? "justify-end" : "justify-between",
          )}
        >
          {!isTemplate ? (
            <>
              {linkFirst || canMakeTemplate ? null : <div role="status">{told}</div>}
              {canMakeTemplate ? (
                <Button variant="quiet" size="entry" data-make-template-entry onClick={onMakingStep}>
                  <LayoutTemplate className="size-4 text-muted-foreground" aria-hidden="true" />
                  <span>{templateCopy.makeTemplate}</span>
                </Button>
              ) : null}
              {linkFirst ? null : (
                <Button ref={primaryButton} type="button" variant="signature" size="dialog-link" onClick={copyLink}>
                  {copyLabel}
                </Button>
              )}
            </>
          ) : (
            <div className="flex items-center gap-2">
              {access === "community" ? (
                <Button type="button" variant="outline-field" size="dialog-link" onClick={copyLink}>
                  <CopyIconSwap copied={copied} positiveCheck />
                  <span>{copied ? templateCopy.linkCopied : templateCopy.copyLink}</span>
                </Button>
              ) : null}
              <Button
                ref={primaryButton}
                type="button"
                variant="signature"
                size={access === "community" ? "dialog-press" : "dialog-link"}
                disabled={publishing}
                onClick={
                  access === "community"
                    ? () => publish(() => actions.publish({ name: listingTitle, description, tags }), true)
                    : copyLink
                }
              >
                {access === "community"
                  ? publishing
                    ? templateCopy.publishing
                    : templateCopy.publishTemplate
                  : copyLabel}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
