# Search actions, icons and logos

After: shape-insert

`tests/browser/editor-icon-search.spec.ts`, `tests/browser/editor-logo-find.spec.ts`, `tests/browser/editor-logo.spec.ts`, `tests/browser/editor-place.spec.ts` and `tests/browser/editor-tools.spec.ts` hold icon search, logo search, Place image and icon swap.

## How to get to it (user POV)

Actions opens a search. A word such as rocket lists icons; choosing rocket places a layer named Icon. Searching star and choosing star swaps that icon. Searching stripe lists Logos, including Stripe Full logo, and choosing it places a layer named Stripe. Place image opens a file chooser.

## Driving it with verify-airdesign

```
$V drive <run> "new deck" "click Actions" 'fill combobox "Search actions, icons and logos" with rocket' "click option rocket" "read layers" "shot canvas" --timeout 20000
```

```
$V drive <run> "new deck" "click Actions" 'fill combobox "Search actions, icons and logos" with rocket' "click option rocket" "click Actions" 'fill combobox "Search actions, icons and logos" with star' "click option star" "wait saved" "read layer Icon" "shot canvas" --timeout 20000
```

```
$V drive <run> "new deck" "click Actions" 'fill combobox "Search actions, icons and logos" with stripe' "see Logos" "shot page" --timeout 20000
```

```
$V drive <run> "new deck" "click Actions" 'fill combobox "Search actions, icons and logos" with stripe' 'click option Stripe Full logo' "wait saved" "read layers" "shot canvas" --timeout 20000
```

The rocket layer was Icon at 120×120. After star, `read layer Icon` still named it Icon and its geometry was `lucide/star`, still 120×120. Stripe Full logo was a layer named Stripe at 288×120. The logo list also showed pack tabs.

Place image needs a file chooser, which drive steps do not set. A scratch journey clicks the Place image option, sets `tests/browser/fixtures/picture.png`, and sees one `[data-slide-box] [data-paint="image"]`. Control+Z removed it. The placed picture was 480×320.

## Gotchas

- `read layers` in the same step as placing a logo can miss the new layer. `wait saved` first; the Stripe layer was there after that and missing before it.
