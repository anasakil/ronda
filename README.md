# Ronda

The Moroccan card game in the browser, against computer players: 1 against 1 or 2 against 2, to 21 or 41 points, in French, English and Darija.

## Run

```bash
npm install
npm run dev      # local development
npm test         # rules and full simulated games
npm run build    # static site in dist/, works from any folder
```

## Structure

| Path | Content |
| --- | --- |
| `src/game/` | Rules, scoring and computer players. Pure TypeScript, no React or browser code. |
| `src/ui/layout.ts` | Position of every card for a screen size. Pure maths. |
| `src/ui/useGame.ts` | Match flow and timing. |
| `src/ui/Table.tsx` | Table, swipe and tap controls. |
| `src/ui/` | Screens, text (`i18n.ts`), sound, saved game. |
| `public/cards/` | The 40 cards. |

## React Native

`src/game/` and `src/ui/layout.ts` can be copied as they are. The parts to rewrite are the views, the sound (`sound.ts`), storage (`storage.ts`, use AsyncStorage) and card animation (Reanimated, fed by `layout()`).

## Rules used

Checked against pagat.com, rasderb.com, rondaclub.app and aujourdhui.ma. Cafés differ, so these are the choices made here:

- **Taking:** same rank, then every card that follows without a gap (7 is followed by 10).
- **Darba:** taking the card just played, +1. The next player can answer with the same rank: +5 (bkhamsa), then +10 (bachra). An answer takes the cards back and cancels the previous points.
- **Missa:** clearing the table, +1, added to a darba (2, 6 or 11). Never on the last card of the pack.
- **Ronda** +1, **tringa** +5: called on the deal, settled when the hands are empty. The strongest takes all the points; equal ones are split.
- **Dealer's last card (l9a3a):** +5 to the dealer's side with a 12; +5 to the others with a 1 or if nothing is taken. Can be turned off.
- **4 first:** with four players, the first deal is 4 cards each and an empty table. Can be turned off.
- **Count:** each card above 20 is worth 1 point. First to 21 or 41.
- A win reached with a darba waits one turn, because it can still be answered.

## Changing the deck

Put 40 SVG or PNG files in a folder, named with number and suit (`ronda-10-flouss.svg`, `6-zrawet.svg`, `cups-07.png`), then:

```bash
npm run cards -- path/to/folder
```

Only use artwork you have the right to publish.

## Card artwork

See `public/cards/LICENSE.md` for where each card comes from.
