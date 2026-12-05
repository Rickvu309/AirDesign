---- MODULE Owner ----
EXTENDS Integers

\* Two accounts, a and b, each with one OAuth grant and a session cookie, call tools on decks.
\* deckA is a's and deckB is b's. b shared viewB with a as can-view and editB with a as
\* can-edit (deck.deck_role in the 0039 migration). unmade is a deck no one created.
\* A call edits a deck or only reads it.

VARIABLES codeA, generationA, revokedA, codeB, generationB, revokedB,
          callHolder, callAccount, callDeck, callKind, callOutcome

vars == <<codeA, generationA, revokedA, codeB, generationB, revokedB,
          callHolder, callAccount, callDeck, callKind, callOutcome>>

Accounts == {"a", "b"}
Decks == {"deckA", "deckB", "viewB", "editB", "unmade"}
Kinds == {"edit", "read"}
Max == 2

Owner(deck) == CASE deck = "deckA" -> "a"
                 [] deck \in {"deckB", "viewB", "editB"} -> "b"
                 [] OTHER -> "nobody"

Role(deck, account) ==
  CASE Owner(deck) = account -> "owner"
    [] deck = "viewB" /\ account = "a" -> "can-view"
    [] deck = "editB" /\ account = "a" -> "can-edit"
    [] OTHER -> "none"

MayEdit(deck, account) == Role(deck, account) \in {"owner", "can-edit"}

Code(account) == IF account = "a" THEN codeA ELSE codeB
Generation(account) == IF account = "a" THEN generationA ELSE generationB
Revoked(account) == IF account = "a" THEN revokedA ELSE revokedB

TypeOK ==
  /\ codeA \in {"none", "client", "open", "used"}
  /\ codeB \in {"none", "client", "open", "used"}
  /\ generationA \in 0..Max
  /\ generationB \in 0..Max
  /\ revokedA \in BOOLEAN
  /\ revokedB \in BOOLEAN
  /\ callHolder \in Accounts \cup {"nobody"}
  /\ callAccount \in Accounts \cup {"nobody"}
  /\ callDeck \in Decks \cup {"none"}
  /\ callKind \in Kinds \cup {"none"}
  /\ callOutcome \in {"none", "landed", "owner", "deck", "invalid"}

\* Only the deck's owner and the people it was shared with act on it through a tool call, and
\* only the owner and a can-edit person edit it. An accepted tool call acts as the account its
\* credential belongs to, the grant's principal for a token and the session's account for a
\* cookie, whatever account the caller claims.
OnlyMembersAct ==
  callOutcome = "landed" =>
    /\ callAccount = callHolder
    /\ Role(callDeck, callAccount) # "none"
    /\ callKind = "edit" => MayEdit(callDeck, callAccount)

Init ==
  /\ codeA = "none" /\ generationA = 0 /\ revokedA = FALSE
  /\ codeB = "none" /\ generationB = 0 /\ revokedB = FALSE
  /\ callHolder = "nobody" /\ callAccount = "nobody"
  /\ callDeck = "none" /\ callKind = "none" /\ callOutcome = "none"

calls == <<callHolder, callAccount, callDeck, callKind, callOutcome>>

Grant(account, code, generation, revoked) ==
  IF account = "a"
  THEN /\ codeA' = code /\ generationA' = generation /\ revokedA' = revoked
       /\ UNCHANGED <<codeB, generationB, revokedB>>
  ELSE /\ codeB' = code /\ generationB' = generation /\ revokedB' = revoked
       /\ UNCHANGED <<codeA, generationA, revokedA>>

Register ==
  \E account \in Accounts :
    /\ Code(account) = "none"
    /\ Grant(account, "client", 0, FALSE)
    /\ UNCHANGED calls

Approve ==
  \E account \in Accounts :
    /\ Code(account) = "client"
    /\ Grant(account, "open", 0, FALSE)
    /\ UNCHANGED calls

Exchange ==
  \E account \in Accounts :
    /\ Code(account) = "open"
    /\ Grant(account, "used", 1, FALSE)
    /\ UNCHANGED calls

\* a's grant rotates and b's grant is revoked, so each account walks one side of the grant's life
\* and the model stays small; specs/oauth checks the grant's whole life for one client.
ExchangeAgain ==
  /\ Code("b") = "used"
  /\ Grant("b", "used", Generation("b"), TRUE)
  /\ UNCHANGED calls

Rotate ==
  /\ Code("a") = "used"
  /\ ~Revoked("a")
  /\ Generation("a") < Max
  /\ Grant("a", "used", Generation("a") + 1, FALSE)
  /\ UNCHANGED calls

ReplayRotated ==
  /\ Code("a") = "used"
  /\ ~Revoked("a")
  /\ Generation("a") > 1
  /\ Grant("a", "used", Generation("a"), TRUE)
  /\ UNCHANGED calls

Revoke ==
  /\ Code("b") = "used"
  /\ ~Revoked("b")
  /\ Grant("b", "used", Generation("b"), TRUE)
  /\ UNCHANGED calls

grants == <<codeA, generationA, revokedA, codeB, generationB, revokedB>>

Outcome(account, deck, kind) ==
  IF deck = "unmade" THEN "deck"
  ELSE IF Role(deck, account) = "none" THEN "owner"
  ELSE IF kind = "edit" /\ ~MayEdit(deck, account) THEN "owner"
  ELSE "landed"

Call(holder, claim, deck, kind) ==
  LET outcome == Outcome(holder, deck, kind) IN
  /\ callOutcome' = outcome
  /\ callDeck' = IF outcome = "landed" THEN deck ELSE "none"
  /\ callKind' = IF outcome = "landed" THEN kind ELSE "none"
  /\ callHolder' = IF outcome = "landed" THEN holder ELSE "nobody"
  /\ callAccount' = IF outcome = "landed" THEN holder ELSE "nobody"
  /\ UNCHANGED grants

Refuse ==
  /\ callHolder' = "nobody"
  /\ callAccount' = "nobody"
  /\ callDeck' = "none"
  /\ callKind' = "none"
  /\ callOutcome' = "invalid"
  /\ UNCHANGED grants

Live(account, generation) ==
  /\ Code(account) = "used"
  /\ ~Revoked(account)
  /\ Generation(account) = generation

CookieCall ==
  \E account \in Accounts, claim \in Accounts, deck \in Decks, kind \in Kinds : Call(account, claim, deck, kind)

TokenCall ==
  \E account \in Accounts, generation \in 1..Max, claim \in Accounts, deck \in Decks, kind \in Kinds :
    /\ Live(account, generation)
    /\ Call(account, claim, deck, kind)

TokenRefused ==
  \E account \in Accounts, generation \in 1..Max :
    /\ ~Live(account, generation)
    /\ Refuse

RefreshAsBearer ==
  Refuse

Next ==
  \/ Register
  \/ Approve
  \/ Exchange
  \/ ExchangeAgain
  \/ Rotate
  \/ ReplayRotated
  \/ Revoke
  \/ CookieCall
  \/ TokenCall
  \/ TokenRefused
  \/ RefreshAsBearer

Spec == Init /\ [][Next]_vars

====
