---- MODULE DeckDefinitions ----
EXTENDS Naturals
\* A block is drawn from deck/card@1, a definition the deck carries. Tab A replaces the definition: one edit adds
\* deck/card@2 and redraws the block from it, writing origin.v with the origin's rev as its base. Tab B changes the
\* block's title prop, a redraw from the version B saw, also based on the origin's rev. Either tab may hold its edit
\* offline and send it later, so each sends against the rev it saw. A undoes its replace. The server lands an edit
\* only when the origin is still at the rev it was compiled on (compileRebuild in
\* packages/doom/src/intents/intent-rebuild.ts). Undo keeps a deck-definition block whole when another author wrote
\* its origin since (pinnedSince in packages/doom/src/history/definition-rules.ts), and a definition a layer names is
\* never removed (settleDefinitions in packages/doom/src/history/apply-edit.ts).
VARIABLES ver, drawn, title, defs, orev, a, aSeen, aRev, b, bSeen, bAfter

vars == <<ver, drawn, title, defs, orev, a, aSeen, aRev, b, bSeen, bAfter>>

Init ==
  /\ ver = 1 /\ drawn = 1 /\ title = "Q3" /\ defs = {1} /\ orev = 0
  /\ a = "idle" /\ aSeen = 0 /\ aRev = 0
  /\ b = "idle" /\ bSeen = 0 /\ bAfter = FALSE

Server == <<ver, drawn, title, defs, orev>>

ReplaceDefinition ==
  /\ a = "idle" /\ ver = 1
  /\ a' = "replace" /\ aSeen' = orev
  /\ UNCHANGED <<ver, drawn, title, defs, orev, aRev, b, bSeen, bAfter>>

SendReplace ==
  /\ a = "replace"
  /\ IF aSeen = orev
       THEN /\ ver' = 2 /\ drawn' = 2 /\ defs' = defs \cup {2} /\ orev' = orev + 1
            /\ a' = "replaced" /\ aRev' = orev + 1
       ELSE /\ a' = "idle" /\ UNCHANGED <<ver, drawn, defs, orev, aRev>>
  /\ UNCHANGED <<title, aSeen, b, bSeen, bAfter>>

ChangeTitle ==
  /\ b = "idle" /\ title = "Q3"
  /\ b' = "prop" /\ bSeen' = orev
  /\ UNCHANGED <<ver, drawn, title, defs, orev, a, aSeen, aRev, bAfter>>

SendTitle ==
  /\ b = "prop"
  /\ IF bSeen = orev
       THEN /\ title' = "Q4" /\ orev' = orev + 1 /\ b' = "done" /\ bAfter' = (a \in {"replaced", "undo"})
       ELSE /\ b' = "idle" /\ UNCHANGED <<title, orev, bAfter>>
  /\ UNCHANGED <<ver, drawn, defs, a, aSeen, aRev, bSeen>>

UndoReplace ==
  /\ a = "replaced"
  /\ a' = "undo" /\ aSeen' = orev
  /\ UNCHANGED <<ver, drawn, title, defs, orev, aRev, b, bSeen, bAfter>>

SendUndo ==
  /\ a = "undo"
  /\ CASE aSeen = aRev /\ orev = aRev ->
            /\ ver' = 1 /\ drawn' = 1 /\ defs' = {1} /\ orev' = orev + 1 /\ a' = "undone"
       [] aSeen # aRev /\ aSeen = orev ->
            /\ a' = "undone" /\ UNCHANGED <<ver, drawn, defs, orev>>
       [] OTHER ->
            /\ a' = "replaced" /\ UNCHANGED <<ver, drawn, defs, orev>>
  /\ UNCHANGED <<title, aSeen, aRev, b, bSeen, bAfter>>

Next == ReplaceDefinition \/ SendReplace \/ ChangeTitle \/ SendTitle \/ UndoReplace \/ SendUndo
Spec == Init /\ [][Next]_vars

DrawnFromItsVersion == drawn = ver
NamedDefinitionHeld == ver \in defs
UndoRestoresExactly == (a = "undone" /\ ~bAfter) => (ver = 1 /\ drawn = 1 /\ defs = {1})
KeptWhenChangedSince == (a = "undone" /\ bAfter) => (ver = 2 /\ 2 \in defs)
====
