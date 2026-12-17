---
name: edit-slides
description: "Read when the person asks to change one or more named slides."
---

# Edit slides

**You own only the slides named.** Every other slide, and every layer you were not asked about, stays as it is.

1. Read the named slides with `get()` and apply `keep-the-persons-work`.
2. Make the change asked. A new exhibit goes through `add-exhibit`. A new title follows `action-title`. A new slide takes a layout from `compose` that differs from its neighbours.
3. Keep the slide's style and its figures unless the change is to them.
4. Run `check-slide` on each slide you change.
5. Run `final-check`.

**Reply:** each slide you changed and what changed on it.
