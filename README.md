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
| `src/ui/` | Screens, text (`i18n.ts`), sound, saved game. |
| `public/cards/` | The 40 cards. |

## React Native

`src/game/` and `src/ui/layout.ts` can be copied as they are. The parts to rewrite are the views, the sound (`sound.ts`), storage (`storage.ts`, use AsyncStorage) and card animation (Reanimated, fed by `layout()`).

## Rules used

Based on https://pagat.com/fishing/ronda.html

- Ronda 1, tringa 5, called automatically. The strongest takes all the points; equal ones are split.
- Taking the card just played: 1. With four players, third in a row 5, fourth 10.
- Missa 1, except with the last card of the pack.
- Each card above 20 is worth 1 point.
- Not included: the 5-point bonus on the dealer's last card, a regional variation.

## Changing the deck

Put 40 SVG or PNG files in a folder, named with number and suit (`ronda-10-flouss.svg`, `6-zrawet.svg`, `cups-07.png`), then:

```bash
npm run cards -- path/to/folder
```

Only use artwork you have the right to publish.

## Card artwork

By Basquetteur (Wikimedia Commons), CC BY-SA 3.0. See `public/cards/LICENSE.md`.
