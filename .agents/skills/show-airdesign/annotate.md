# Annotate a screen for a person

An annotated image is evidence for one claim on a `logic` page. Commands are `verify-airdesign`'s (`$V`, see its SKILL.md).

Crop to the thing the note names, keep enough around it to place it, put one true note on each numbered callout, and check a stranger sees the point in ten seconds. [The design review](../verify-airdesign/look/design-review.md) has note examples.

A callouts file holds one block per changed state from `$V states`:

```json
[
  {
    "state": "doom-agent-empty",
    "title": "Agent panel, empty",
    "crop": "[data-editor-panel]",
    "callouts": [{ "at": "[data-aira-welcome] h2", "note": "Empty panel names Aira and what to check (was blank)" }]
  }
]
```

`crop` and `at` take CSS selectors or boxes in CSS px. `click` lists selectors to click after reaching the state. Set `"target": "element"` for a border or frame; text is the default. Name the measured change in each note.

Run `$V before-after callouts.json` for a PR, or `$V annotate <run> callouts.json` for one run. Open every `annotated-N.png`: each arrow points at what its note names on both sides, and each note is true. A grey number is right only when the thing is new or gone. A `Failed on main` tag supports no claim: fix that journey or say why before you publish. Use the per-callout photos under `callouts/` as `logic` leaf evidence.

`$V publish <out-dir> --pr <number>` writes `before-after.published.md`; paste it into the PR body as is.

Where nothing can be uploaded, as in a cloud session, let the branch carry the picture. The repository is public, so use sample people only. Open the PR first, as a draft, because the name holds its number:

```sh
mkdir -p before-after && cp <picture.png> before-after/pr-<number>-<what-it-shows>.png
git add before-after && git commit -m "Show the change before and after"
git rm -rq before-after && git commit -m "Take the picture out of the branch"
```

Push both commits, name the file under `## Before / after`, and say there what each side shows. `bar` reads the picture from the first commit and prints a link to it. Merge it with a squash only, so the picture never enters main. `pnpm land` does that by itself. Where it cannot run, use `gh api -X PUT repos/<owner>/<repo>/pulls/<number>/merge -f merge_method=squash -f sha=<head>`.

Post every PR comment with `$V comment <pr> <markdown-file>`; it refuses one that carries an agent line.
