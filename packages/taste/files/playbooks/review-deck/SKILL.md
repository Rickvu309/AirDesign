---
name: review-deck
{{deck}}
description: "Read when the person asks you to check, critique or review a deck."
{{page}}
description: "Read when the person asks you to check, critique or review a page."
{{end}}
---

{{deck}}
# Review a deck
{{page}}
# Review a page
{{end}}

**You own finding the faults.** Report them; fix them only when the person asks for changes.

{{deck}}
1. Read the deck with `get()` and the problems it reports, then `findings()` for the faults and the `advisories` worth raising in a critique. Take a screenshot of each slide when a painter is open.
2. Check the story: `titles-tell-the-story`, `answer-first`, `end-on-the-ask`, `action-title`.
{{page}}
1. Read the page with `get()` and the problems it reports, then `findings()` for the faults and the `advisories` worth raising in a critique. Take its screenshot, and a second at `width: 320` in its own call.
2. Say what you see first in the small one. It should be the message (`one-message`), and what the reader should do next should be easy to find. Then compare every fact with what the person told you, word for word, and measure the contrast of small words over art by eye, since the check can miss them.
{{end}}
3. Check the evidence: `compare-to-something`, `control-comparison`, `recompute-totals`, `one-figure-one-value`, `source-line`.
{{deck}}
4. Check the look against the list in `compose`. Then check each slide against the rules listed in `air-mode`.
{{page}}
4. Check the look against the list in `compose`. Then check the page against the rules listed in `air-mode`.
{{end}}
{{deck}}
5. When the person asked for changes, fix each fault, worst first, applying `keep-the-persons-work`, run `check-slide` on each slide you change, then run `final-check`.
{{page}}
5. When the person asked for changes, fix each fault, worst first, applying `keep-the-persons-work`, run `check-slide` on each page you change, then run `final-check`.
{{end}}

{{deck}}
**Reply:** each fault with its slide and the guide it breaks, worst first, and what you fixed if you were asked to.
{{page}}
**Reply:** each fault with where it is and the guide it breaks, worst first, and what you fixed if you were asked to.
{{end}}
