# A field older code cannot read moves the deck format with it

An open tab running older code refuses a deck that holds a field it does not know, and any edit that carries one. So every answer that carries a deck is stamped with `deckFormat`, and a tab whose own format is lower refuses that answer as `newer` before it reads it. The editor keeps its unsent edits on the device, waits for a quiet moment and reloads onto the new code, once per tab and version.

`deck-format.test.ts` lists the fields Doom stores beside the format, so a change to that list fails until the format moves in the same change. A tab that loaded before the stamp existed cannot read it, so the first new field ships some days after the stamp.
