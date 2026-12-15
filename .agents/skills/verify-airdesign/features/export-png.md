# Export as PNG

After: export-pptx

`tests/browser/export-png.spec.ts` holds the current slide and a zip of every slide.

## How to get to it (user POV)

Share, then the Export tab. Current and PNG download one picture of the slide on screen. Add a slide, choose All, and PNG downloads one zip.

## Driving it with verify-airdesign

```
$V drive <run> "new deck" "click Share" "click tab Export" "click radio Current" "click radio PNG" "click button Export" "see Exported" "shot page" --timeout 20000
```

```
$V drive <run> "new deck" "click Add slide" "click Share" "click tab Export" 'click radio "All (2)"' "click radio PNG" "click button Export" "see Exported" "shot page" --timeout 30000
```

Drive has no download step. A scratch journey waits for `download`, reads the file, and checks the pixels. On this stack that file was `Blank deck 1.png` at 3840×2160, and `Blank deck.zip` held `Blank deck 1.png` and `Blank deck 2.png`, each the same size.

## Gotchas

- The Exported notice also offers Make template. `see Exported` is the export. The file check is the download.
