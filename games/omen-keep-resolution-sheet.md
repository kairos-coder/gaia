# THE OMEN KEEP — RESOLUTION SHEET
*Every number below is read from the v4 engine source (`omen-keep-engine-v4.js`, extracted verbatim from the live game). Compiled by Clio, 2026-12-08, at the council's request. Where this sheet and the code ever disagree, the code governs — and the referee runs the code.*

## The board and the anchors
- 5×5 squares. Cell names: **A1 is the top-left square**, E5 the bottom-right (letter = column, number counts down from the top row as 5).
- Keeps sit on lattice **points**, not squares. Anchors are numbered 0–15 in a 4×4 grid of points, left to right, top to bottom. Anchor *a* has point coordinates (a mod 4, a ÷ 4). Its **wall** is the four squares whose top-left square is at cell index ⌊a/4⌋×5 + (a mod 4): that cell, the cell to its right, the cell below, and the cell below-right. Example: anchor 6 → wall = B3, C3, B2, C2 in cell names (cells 7, 8, 12, 13).
- A keep is **held** when all four wall squares hold cards of one court (settled or not) — or when a **settled Tower** stands on one of its wall squares, the wall is unruined, and the wall is not wholly enemy-owned. If **any** wall square is ruined, that keep can never be held again.
- The Great Keep scores the same 5 as any keep; it yields 2 ambrosia instead of 1.

## Summoning
- One summon per turn is free. A second summon costs **5 mana**. **Draw** a card: 3 mana (lab only). **Settle now** (instant-settle one of your unsettled cards): 4 mana. **Breach** (summon anywhere): 8 mana.
- A summon is legal on an empty, unruined square that is either in your **home row** (South: the bottom row, rank 1; North: the top row, rank 5) or **adjacent to one of your cards**. The Fool, or any card summoned by Breach, may go to any empty unruined square.
- Starting mana is 6. There is no summon cost beyond the second-summon fee.

## Power (combat strength of a card on the board)
power = number, then:
- **Roads:** if the card itself *counts for roads* (it is settled, or a living-road pip, or a road-builder — the Chariot, the Hermit, The Lantern), it gains **+1 for each adjacent friendly card that also counts for roads**, and **+2 instead of +1 when that neighbour is a living-road pip** (pips 1–4 of any suit).
- **Bonds:** +3 if an adjacent friendly card is its bond partner. The bond table is exactly three pairs, Majors only — **The Lovers ↔ The Chariot, Strength ↔ The Hermit, Justice ↔ Death**. Pips and courts have no bonds.
- **Fed:** a card fed with ambrosia has its whole base (number + roads + bonds) **doubled**.
- **Horned:** +3, added after any doubling (see King below).

## Arrival, capture, sorties
- On summon, the arriving card **captures** adjacent **unsettled** enemy cards whose power is strictly less than its own power: it takes the **highest-numbered** legal target first, **one** card — **the Chariot takes up to two**. Settled cards are immune to capture and to Death's reap.
- A captured card changes owner, becomes unsettled, and remembers the capture: **captured a second time, it is destroyed** to the Graveyard instead.
- **Death** on summon reaps the **weakest** unsettled adjacent enemy (destroyed). Death and the Devil **ruin their own square when they settle** (including by instant-settle) and are consumed; the ruining court gathers **no mana at the next dawn**.
- **Encirclement:** an unsettled card whose four orthogonal neighbours are all enemy-owned is captured by the enemy.
- **Sortie:** a settled card may strike an adjacent enemy (settled or not) whose power is strictly less than its own; the target is destroyed. When several targets qualify, the engine strikes the **weakest**. Allowances per turn: **1 per settled card; Knights 2; the Knight of Swords 3**.
- **The Fool** summons anywhere, free of the second-summon fee logic — he simply goes anywhere empty.
- **Judgement**, once per match per court, on summon: the **highest-numbered** card in the Graveyard returns to your hand.

## Court verbs (on summon)
- **Page (Spy):** draw a card.
- **Queen (Medic):** the **top card of the shared Graveyard** — the most recently fallen card, *whosever it was* — returns to the Queen's summoner's hand.
- **King (Horn):** every settled friendly card **in the King's row** (the same rank, all five squares) gains +3 power until the next dawn.
- **Knight:** no summon verb; his gift is the double sortie (three for the Knight of Swords).

## The specials (they stand in the deck in place of the cards named)
- **The Hare** (1, for the Ace of Wands): living road; pays **4 mana** on summon.
- **The Ferryman** (5, for the 5 of Cups): once, when a friendly card beside him would be destroyed, it returns to its owner's hand instead.
- **The Lantern** (9, for the 9 of Swords): a road-builder — roads through him count from the moment he arrives.

## Dawn (start of each court's turn, in this order)
1. Cards that were summoned in an earlier round **settle** (Death/Devil ruin instead). Fed and horn flags clear.
2. **Mana:** settled count + ⌊road-pairs ÷ 2⌋, **capped at 10**, added to your store. Road-pairs: each adjacent friendly pair among your settled cards counts once — **2 if either end is a living-road pip, else 1**. A court paying a ruin's price gathers 0.
3. **Ambrosia:** 1 per keep you hold, 2 for the Great Keep. Unspent ambrosia from yesterday is gone — the new yield replaces it. Feeding (one ambrosia per card per dawn) doubles that settled card's base power until your next dawn.

## Omens (one per round, both courts, before South's dawn)
Sun +3 mana each · Star draw each · Wheel +2 mana and draw each · Temperance +2 mana each · **Justice: the court with strictly fewer settled cards gains 3 mana; on a tie, nobody gains** · Death: the strongest unsettled card on each side is destroyed · Hermit: the oldest unsettled card on each side settles at once · Moon: the next omen's *display* is veiled; its effect still falls. (In the council simulation round, the omen stream is fixed by the referee and published in advance.)

## Gravitas (the count) and the Watches
gravitas = **cards** (number ×2 if settled, ×1 if not — fed and horn do *not* change the count) + **Banner** (your highest settled number, counted again, only if it is strictly higher than the enemy's highest settled number) + **5 per keep held** + **Long Wall 8** (your largest connected cluster of cards is at least 4 and strictly larger than the enemy's) + **⌊mana ÷ 3⌋**.
- A match is three **Watches** (Dawn, Noon, Dusk) of four rounds. At a Watch's end the higher gravitas takes the **gem**; a **tied Watch gives no gem to either court**.
- When a Watch turns: settled cards standing on a keep their owner holds **stand**; ruins remain; every other card goes to the Graveyard; hands are banked (kept); mana resets to 6; ambrosia spoils. Passing a Watch banks your hand and locks you out of that Watch.
- **First court to 2 gems wins.** If gems are tied after the Dusk Watch, the higher final gravitas wins; exactly equal is a draw.
