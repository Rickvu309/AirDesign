# Set an element's design from the Design panel

After: connector-diagram

`tests/browser/editor-design.spec.ts`, `tests/browser/editor-design-theme.spec.ts`, `tests/browser/editor-gradient-fill.spec.ts` and the `tests/browser/control-*.spec.ts` specs hold the panel; `apps/web/src/editor/control-kinds.test.ts` lists the kinds it never shows. `tests/browser/layer-name.spec.ts` holds the layer name. `tests/browser/editor-arrange.spec.ts` holds hide, lock, Show all and Unlock all.

## How to get to it (user POV)

Select a layer and open Design. The header button is Rename layer. The textbox is Layer name. Enter keeps the new name. An empty name is refused. Control+Shift+H hides the selected layer. Control+Shift+L locks it. The panel then says how many are hidden or locked, and Show all and Unlock all bring them back.

## Driving it with verify-airdesign

```
$V drive <run> "new deck" "select Title" "click Design" 'click button "Rename layer: Title"' 'fill textbox "Layer name" with Revenue' "press Enter" "wait saved" "read layer Revenue" "shot design" --timeout 20000
```

```
$V drive <run> "new deck" "select Title" "click Design" 'click button "Rename layer: Title"' 'fill textbox "Layer name" with " "' "press Enter" "see Enter a name for this layer." "shot design" --timeout 20000
```

```
$V drive <run> "new deck" "select Title" "press Control+Shift+h" "press Escape" "select Subtitle" "press Control+Shift+l" "press Escape" "click Design" "see 1 hidden layer" "see 1 locked layer" "shot design" "click Show all" "wait saved" "see no 1 hidden layer" "click Unlock all" "wait saved" "see no 1 locked layer" "select Title" --timeout 20000
```

Revenue was shape s:4 and its text was still Untitled. A space in Layer name showed the alert and left the name Title. Show all and Unlock all sat on the slide's design panel. After both, Title could be selected again.

## Gotchas

- Escape after the hide or lock shortcut leaves the layer, so the next select hits a different one. The counts are "1 hidden layer" and "1 locked layer".
