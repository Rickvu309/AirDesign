# Share a deck

After: export-png

`tests/browser/share.spec.ts` and `tests/browser/guest-deck.spec.ts` hold email, the link, and a signed-out guest.

## How to get to it (user POV)

Share. Add an email and Invite, then set that person's permission to Can view or Can edit. General access is Restricted or Everyone. Everyone shows Anyone with the link, set to Can view or Can edit. Copy link copies the deck URL.

A signed-out visitor on a Restricted deck gets "Sign in to open this file". Everyone and Can view shows the slides, "1 / 1", and Sign in, with no editor. Everyone and Can edit adds "Sign in to edit". A signed-in Can view person, once the link is Restricted again, gets "View only" and no editor. A signed-in Can edit person gets the editor; Add slide shows up on the owner's slide list.

## Driving it with verify-airdesign

```
$V drive <run> "new deck" "click Share" "see Restricted" "see Everyone" "see Add people by email" "shot page" --timeout 20000
```

```
$V drive <run> "new deck" "click Share" 'fill textbox "Add people by email" with ada@example.com' "click Invite" "see ada@example.com" 'click combobox "Permission for ada@example.com"' 'click option "Can view"' "click radio Everyone" 'click combobox "Permission for anyone with the link"' 'click option "Can edit"' "shot page" --timeout 20000
```

Drive has one signed-in browser. A scratch journey opens a second context with no cookies for the guest, then copies `context.cookies()` after each `signIn` into a new context. `post(shareRoutes.people, { deck }, owner.cookie)` listed owner, can-view, and can-edit. With Everyone left on Can edit, the can-view person still got the editor. After Restricted, that person showed "View only" and the can-edit person added a slide the owner then had two of.

## Gotchas

- An invite starts on Can edit. The link starts on Can view (`apps/web/src/export/share-body.tsx:259`).
- The permission combobox is named with the account name once that address has signed in (`personName` in `apps/web/src/export/share-controls.tsx:85`). An address that has never signed in keeps the email, as `ada@example.com` did. Scope the combobox to the list item that contains the email when two people share one name.
- Everyone set to Can edit opens the editor for any signed-in account, including one invited as Can view. Set Restricted before checking the email role.
