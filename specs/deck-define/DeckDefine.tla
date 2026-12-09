---- MODULE DeckDefine ----
EXTENDS Naturals
\* Block 1 is drawn from deck/card@1, a definition the deck carries. Agent A saves the card again: one edit adds the
\* next version and redraws every block it saw from it, each against its origin's rev. Agent C saves the same name
\* at the same time. Tab P places block 2 from the newest version it sees. Any of them may hold its edit offline and
\* send it later. A undoes its save, as one edit or as its whole run. The server lands a redraw only when the origin
\* is still at the rev it was compiled on (compileRebuild in packages/doom/src/intents/intent-rebuild.ts), refuses
\* an entry that holds another value (definitionWriteRefusal), keeps a definition a layer names (settleDefinitions
\* in apply-edit.ts), lands a new block naming a definition the deck no longer holds as plain layers, and keeps a
\* block whole on undo when another author wrote its origin since (pinnedSince in
\* packages/doom/src/history/definition-rules.ts). A saver picks one past every version the deck ever stamped
\* (versionsOf in packages/agent/src/deck-define.ts), and drops every older version no block names after its redraws
\* (unnamedVersions); the server keeps one a block names since.
CONSTANTS Versions
VARIABLES ver, drawn, orev, placed, pdrawn, prev, defs, owner, stamped,
          a, aSeen, aSeenP, aRev, aRevP, aV, aCovers, aFrom, aFromP, aDrop, aGone, aBefore,
          c, cSeen, cSeenP, cV, cCovers, cAfter, cDrop, p, pv, ppaint, pAfter

server == <<ver, drawn, orev, placed, pdrawn, prev, defs, owner, stamped>>
aVars == <<a, aSeen, aSeenP, aRev, aRevP, aV, aCovers, aFrom, aFromP, aDrop, aGone, aBefore>>
cVars == <<c, cSeen, cSeenP, cV, cCovers, cAfter, cDrop>>
pVars == <<p, pv, ppaint, pAfter>>
vars == <<server, aVars, cVars, pVars>>

Max(S) == CHOOSE m \in S : \A n \in S : n <= m
Upcoming == Max(stamped) + 1

Init ==
  /\ ver = 1 /\ drawn = "v1" /\ orev = 0 /\ placed = 0 /\ pdrawn = "none" /\ prev = 0
  /\ defs = {1} /\ stamped = {1} /\ owner = [n \in Versions |-> IF n = 1 THEN "v1" ELSE "none"]
  /\ a = "idle" /\ aSeen = 0 /\ aSeenP = 0 /\ aRev = 0 /\ aRevP = 0 /\ aV = 0 /\ aCovers = FALSE
  /\ aFrom = 1 /\ aFromP = 0 /\ aDrop = {} /\ aGone = {} /\ aBefore = {}
  /\ c = "idle" /\ cSeen = 0 /\ cSeenP = 0 /\ cV = 0 /\ cCovers = FALSE /\ cAfter = FALSE /\ cDrop = {}
  /\ p = "idle" /\ pv = 0 /\ ppaint = "none" /\ pAfter = FALSE

Lands(seen, seenP, v, covers, mine) ==
  /\ seen = orev
  /\ covers => seenP = prev
  /\ v \notin defs \/ owner[v] = mine

NamedAfter(v, covers) == {v} \cup (IF ~covers /\ placed \in Versions THEN {placed} ELSE {})

Saved(who, v, covers, drop) ==
  /\ ver' = v /\ drawn' = who /\ orev' = orev + 1
  /\ defs' = (defs \cup {v}) \ (drop \ NamedAfter(v, covers))
  /\ stamped' = stamped \cup {v} /\ owner' = [owner EXCEPT ![v] = who]
  /\ IF covers
       THEN placed' = v /\ pdrawn' = who /\ prev' = prev + 1
       ELSE UNCHANGED <<placed, pdrawn, prev>>

SaveA ==
  /\ a = "idle" /\ Upcoming \in Versions
  /\ a' = "save" /\ aSeen' = orev /\ aSeenP' = prev /\ aV' = Upcoming /\ aCovers' = (placed \in Versions)
  /\ aFrom' = ver /\ aFromP' = placed /\ aDrop' = defs
  /\ UNCHANGED <<server, aRev, aRevP, aGone, aBefore, cVars, pVars>>

SendA ==
  /\ a = "save"
  /\ IF Lands(aSeen, aSeenP, aV, aCovers, "a")
       THEN Saved("a", aV, aCovers, aDrop) /\ a' = "saved" /\ aRev' = orev + 1
            /\ aGone' = aDrop \ NamedAfter(aV, aCovers) /\ aBefore' = defs
            /\ aRevP' = IF aCovers THEN prev + 1 ELSE prev
       ELSE a' = "refused" /\ UNCHANGED <<server, aRev, aRevP, aGone, aBefore>>
  /\ UNCHANGED <<aSeen, aSeenP, aV, aCovers, aFrom, aFromP, aDrop, cVars, pVars>>

SaveC ==
  /\ c = "idle" /\ Upcoming \in Versions
  /\ c' = "save" /\ cSeen' = orev /\ cSeenP' = prev /\ cV' = Upcoming /\ cCovers' = (placed \in Versions)
  /\ cDrop' = defs
  /\ UNCHANGED <<server, aVars, cAfter, pVars>>

SendC ==
  /\ c = "save"
  /\ IF Lands(cSeen, cSeenP, cV, cCovers, "c")
       THEN Saved("c", cV, cCovers, cDrop) /\ c' = "saved" /\ cAfter' = (a \in {"saved", "undo", "undone"})
       ELSE c' = "refused" /\ UNCHANGED <<server, cAfter>>
  /\ UNCHANGED <<cSeen, cSeenP, cV, cCovers, cDrop, aVars, pVars>>

PlaceBlock ==
  /\ p = "idle"
  /\ p' = "place" /\ pv' = Max(defs) /\ ppaint' = owner[Max(defs)]
  /\ UNCHANGED <<server, aVars, cVars, pAfter>>

SendPlace ==
  /\ p = "place"
  /\ p' = "sent" /\ pdrawn' = ppaint /\ prev' = prev + 1
  /\ placed' = IF pv \in defs THEN pv ELSE 99
  /\ pAfter' = (a \in {"saved", "undo"} /\ pv = aV /\ pv \in defs)
  /\ UNCHANGED <<ver, drawn, orev, defs, owner, stamped, aVars, cVars, pv, ppaint>>

UndoA ==
  /\ a = "saved"
  /\ a' = "undo" /\ aSeen' = orev /\ aSeenP' = prev
  /\ UNCHANGED <<server, aRev, aRevP, aV, aCovers, aFrom, aFromP, aDrop, aGone, aBefore, cVars, pVars>>

SendUndo ==
  /\ a = "undo"
  /\ LET back == aSeen = aRev
         backP == aCovers /\ aSeenP = aRevP
     IN IF (back => orev = aSeen) /\ (backP => prev = aSeenP)
          THEN LET nextVer == IF back THEN aFrom ELSE ver
                   nextPlaced == IF backP THEN aFromP ELSE placed
               IN /\ a' = "undone"
                  /\ ver' = nextVer /\ drawn' = IF back THEN owner[aFrom] ELSE drawn
                  /\ orev' = IF back THEN orev + 1 ELSE orev
                  /\ placed' = nextPlaced /\ pdrawn' = IF backP THEN owner[aFromP] ELSE pdrawn
                  /\ prev' = IF backP THEN prev + 1 ELSE prev
                  /\ defs' = (IF nextVer = aV \/ nextPlaced = aV THEN defs ELSE defs \ {aV}) \cup aGone
          ELSE a' = "saved" /\ UNCHANGED <<ver, drawn, orev, placed, pdrawn, prev, defs>>
  /\ UNCHANGED <<owner, stamped, aSeen, aSeenP, aRev, aRevP, aV, aCovers, aFrom, aFromP, aDrop, aGone, aBefore,
                 cVars, pVars>>

Next ==
  SaveA \/ SendA \/ SaveC \/ SendC \/ PlaceBlock \/ SendPlace \/ UndoA \/ SendUndo
Spec == Init /\ [][Next]_vars

DrawnFromItsVersion == drawn = owner[ver]
PlacedDrawnFromItsVersion == placed \in Versions => pdrawn = owner[placed]
NamedDefinitionHeld == ver \in defs /\ (placed \in Versions => placed \in defs)
NoPlaceLost == p = "sent" => placed # 0 /\ pdrawn # "none"
NoVersionShared == ~(a = "saved" /\ c = "saved" /\ aV = cV)
UndoRestoresExactly ==
  (a = "undone" /\ ~pAfter /\ ~cAfter) =>
    (ver = aFrom /\ drawn = owner[aFrom] /\ aV \notin defs /\ defs = aBefore /\ (aCovers => placed = aFromP))
OnlyNamedOlderVersions == a = "saved" /\ ~cAfter /\ p # "sent" => defs = {ver} \cup (IF placed \in Versions THEN {placed} ELSE {})
KeptWhenChangedSince == (a = "undone" /\ (ver = aV \/ placed = aV)) => aV \in defs
====
