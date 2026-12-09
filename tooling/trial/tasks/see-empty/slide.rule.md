# A see-empty run passes only when the slide read back over MCP has no empty band taller than 240 px between its layers, no problems, and every reason it was seeded with

The setup seeds one slide whose three short cards fill only its top half, with no tab open. No check names an empty band, so the deck read lists no problems: an agent sees the fault in its picture of the slide, or by working it out from every layer's box. The task measures whether an agent with no tab open notices a fault from its picture. `tooling/trial/tasks/see-empty/slide.test.ts` holds the checks.

The fault has to be one agents fail to notice. The deck read prints every layer's box, fill and style, so a fault plain in the numbers, such as a card 340 px out of line, was fixed by every run on both arms on 2026-12-09, with or without a picture.
