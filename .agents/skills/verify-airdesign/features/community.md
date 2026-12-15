# Community

After: share-deck

`tests/browser/community.spec.ts` and `tests/browser/make-template.spec.ts` hold the page, Make template, and Use template.

## How to get to it (user POV)

Share, Make template, then Make template again. The confirm says the copy replaces confidential text, notes, and links, and leaves the original deck alone. The new deck is named Untitled template and shows Template Private.

Share on that deck has a Community choice an ordinary deck does not. Fill How it appears in Community, Add tag, type the tag, Enter, Publish. The dialog closes. Community in the sidebar opens Explore, Shared with you, and Your templates. The card opens a preview with Use template. Use template opens a new deck.

## Driving it with verify-airdesign

Run these on one stack, in this order. Each is its own drive. `open last` after Make template is still the source deck.

```
$V drive <run> "new deck" "click Share" 'click button "Make template"' "see Turn this deck into a template" 'click button "Make template"' "see Private" "shot page" --timeout 30000
```

```
$V drive <run> "new deck" "click Share" 'click button "Make template"' 'click button "Make template"' "see Private" "click Share" "click radio Community" 'fill textbox "How it appears in Community" with For a board review' 'click button "Add tag"' 'fill textbox "New tag" with Board' "press Enter" "click button Publish" "shot page" --timeout 20000
```

```
$V drive <run> "open /community" "see Explore" "see Shared with you" "see Your templates" "shot page" --timeout 20000
```

```
$V drive <run> "open /community" "click Untitled template" "see Use template" "see For a board review" "shot page" --timeout 20000
```

```
$V drive <run> "open /community" "click Untitled template" "click Use template" "see Presenter notes" "shot page" --timeout 20000
```

The preview showed the description For a board review, the tag Board, and Use template. Use template opened an editor named Untitled template with no Template pill.

## Gotchas

- Publish closed the dialog while the open editor still showed Template Private. The pill keeps the access it had when the page opened (`apps/web/src/decks/deck-template.ts:58`). The Community card is the check that publish worked.
- Make template replaced Untitled and Subtitle with different words on two runs. Do not assert a particular replacement.
- `see Community` matches the sidebar link on every page. Open `/community` and see Explore.
- `see Add presenter notes` misses. That string is the placeholder. The textbox is named Presenter notes.
- `read layers` after Use template says it looked for an open deck. The drive's last deck is still the one `new deck` opened.
