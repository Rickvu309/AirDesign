# A five-asks run passes only when the deck read back over MCP has five slides, each holding a block its plain-language ask names

`tooling/trial/tasks/five-asks/deck.test.ts` holds it. The stack and its session cookie follow the three-slides rule.

Each ask fits inside the limits of a block it accepts, so a correct agent can pass. Slide 3 gives eight markets because `scatter` takes 8 items or more; with six, every run on 2026-12-09 was refused and fell back to a table. The four other asks drew no refusal in those 10 runs.
