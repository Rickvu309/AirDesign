---
name: edit-slides
{{deck}}
description: "Read when the person asks to change one or more named slides."
{{page}}
description: "Read when the person asks to change something on a page, or one of several pages."
{{end}}
---

{{deck}}
# Edit slides
{{page}}
# Edit a page
{{end}}

{{deck}}
**You own only the slides named.** Every other slide, and every layer you were not asked about, stays as it is.
{{page}}
**You own only the change named.** Every other page, and every layer you were not asked about, stays as it is.
{{end}}

{{deck}}
1. Read the named slides with `get()` and apply `keep-the-persons-work`.
2. Make the change asked. A new exhibit goes through `add-exhibit`. A new title follows `action-title`. A new slide is designed with `compose`, in the deck's look.
3. Keep the slide's style and its figures unless the change is to them.
4. Run `check-slide` on each slide you change.
{{page}}
1. Read the page with `get()`, take its screenshot, and apply `keep-the-persons-work`.
2. Make the change asked. A new exhibit goes through `add-exhibit`. New words take the size of the level they join, and the message stays the first thing seen.
3. Make room by moving or resizing what sits beside the change, never by shrinking words under `real-size`.
4. Run `check-slide` on each page you change.
{{end}}
5. Run `final-check`.

{{deck}}
**Reply:** each slide you changed and what changed on it.
{{page}}
**Reply:** each page you changed and what changed on it.
{{end}}
