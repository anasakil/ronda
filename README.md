# Ronda

Four Moroccan games in the browser, against the computer or online with friends, in French, English and Darija:

- **Ronda**: 1 against 1 or 2 against 2, to 21 or 41 points.
- **Hez 2** (hez jouj): 2 to 4 players, each for themselves, first to 1, 3 or 5 rounds.
- **Dama** (الضامة): 1 against 1, 8 by 8, flying dames, nfakh as an option, first to 1, 2 or 3 rounds.
- **Kant Copy**: 2 against 2, in real time, with a secret sign between partners, to 3, 5 or 7 points.
- **Parchís** (البارتشي): 2 to 4 players, Spanish rules with one die, first to 1, 2 or 3 games.

## Run

```bash
npm install
npm run dev      # local development
npm test         # rules and full simulated games
npm run build    # static site in dist/, works from any folder
```

The build also writes one page per language for search engines (`/`, `/en/`, `/ar/`), with their own title, description, hreflang links, social cards and structured data, plus `robots.txt` and `sitemap.xml` (`scripts/seo.mjs`). They use `https://ronda.anasakil.dev`; set `SITE_URL` to build for another address.

## Online with friends

The game and its server are one Cloudflare Worker, with one Durable Object per table. Both run on the Workers Free plan.

```bash
npm run online       # game + server on http://localhost:8787
npx wrangler login   # once, opens Cloudflare in the browser
npm run deploy       # puts it online at https://ronda.<your-name>.workers.dev
```

- The server deals, checks every move and counts the points. A player only ever receives their own cards.
- A private key in the browser gives a player their chair back after a refresh or a lost connection.
- 25 seconds per turn, then the computer plays that card. It also plays for empty chairs and absent players.
- Anyone else with the link, or who chooses "Watch", is a visitor (up to 40 per table). Visitors never receive a hand, a hidden card or a secret sign, and their messages are ignored.
- **Tournament**, 1 against 1, for Dama, Ronda and Hez 2. **Playoff:** 2 to 16 players, drawn as a tree; with an odd number one player goes straight to the next round, never the same one twice. **Botola:** 2 to 8 players, everybody meets everybody, 3 points for a win; equal points are settled by the matches among those players, then the score difference. One Durable Object (`Cup`) holds the board and opens a table for each match. Players who are out, or waiting, can watch any live match. Codes start with `T`. Whoever does not come within 60 seconds loses the match.
- 45 seconds per turn in dama.
- A table is deleted after 30 minutes with nobody connected.
- "Play with friends" is hidden when the page is hosted without this server, for example as a plain static site.

## Structure

| Path | Content |
| --- | --- |
| `src/game/` | Rules, scoring and computer players. Pure TypeScript, no React or browser code. |
| `src/game/hez.ts` | Hez 2: rules and computer player. |
| `src/game/kant.ts` | Kant Copy: rules, computer players and what is due when. |
| `src/ui/KantTable.tsx`, `useKant.ts`, `kantLayout.ts` | Kant Copy on screen. |
| `src/ui/HezTable.tsx`, `useHez.ts`, `hezLayout.ts` | Hez 2 on screen. `parts.tsx` holds what both games share. |
| `src/game/dama.ts` | Dama: rules and computer player. |
| `src/ui/DamaTable.tsx`, `useDama.ts`, `damaLayout.ts`, `capArt.tsx` | Dama on screen. |
| `src/game/parchis.ts` | Parchís: rules and computer player. |
| `src/ui/ParchisTable.tsx`, `useParchis.ts`, `parchisArt.tsx`, `src/online/parchisView.ts` | Parchís on screen, and the board as each chair sees it. |
| `src/ui/Cup.tsx`, `useCup.ts`, `src/online/cup.ts`, `worker/cup.ts` | Tournament: page, connection, messages, board. |
| `src/ui/Plan.tsx` | The playoff drawing. |
| `src/ui/GameRules.tsx` | The rules of a match: the step before playing, online, and in the settings. |
| `src/online/watch.ts` | What a visitor may see. |
| `src/ui/layout.ts` | Position of every card for a screen size. Pure maths. |
| `src/ui/motion.ts` | Card movement: one spring engine, no CSS animation on cards. Cards use springs, dama caps glide for a given time: several jumps are one movement, a late frame slows it instead of making it jump. |
| `src/ui/think.ts` | The dama computer player, in its own thread so that no frame is lost. |
| `src/ui/useGame.ts` | Match flow and timing. |
| `src/ui/Table.tsx` | Table, swipe and tap controls. |
| `src/ui/` | Screens, text (`i18n.ts`), sound, saved game. |
| `src/online/` | Messages between browser and server, and what each player may see. |
| `worker/room.ts` | One online table: chairs, turns, time limits. No network code, fully tested. |
| `worker/index.ts` | Cloudflare Worker and Durable Object around it. |
| `src/assets/cards/` | Two decks of 40 cards: `maroc` and `classic`. |

## React Native

`src/game/` and `src/ui/layout.ts` can be copied as they are. The parts to rewrite are the views, the sound (`sound.ts`), storage (`storage.ts`, use AsyncStorage) and card animation (Reanimated springs, with the values from `motion.ts`, fed by `layout()`).

## The table

The zarbia is an original design, woven by `scripts/make-rug.py`: a border cut in nine that fits any screen, a field that tiles, and a medallion. The green cloth is still there in the settings.

## Kant Copy rules used

No written Moroccan rules were found, only that it is played 2 against 2. The game follows its French and English relatives (Kems, Kent, Carré-Coupé):

- 4 cards each, 4 open in the middle. No turns: swap one card for one, the first to touch a card gets it.
- New cards in the middle when all four agree, or after 13 seconds without a swap.
- Each team has a secret sign, new every round. Everyone sees the signs that are made; false ones are allowed.
- **Kant:** the partner has four alike, +1 (+2 if both have). **Copy:** an opponent has four, +1 (+2 if both have). A wrong call gives 1 point to the other team.
- The server keeps the hands and the other team's sign to itself until the round ends.

## Hez 2 rules used

Families and apps differ. These are the most common choices, compared across published rules (toutigame.com, astoraholding.com, atlasforge-studios.com and several app listings):

- 5 cards each (4 or 7 as an option), one card turned up, which has no effect.
- Follow the suit or the number, or draw one card and pass. Drawing is always allowed.
- **2:** the next player takes 2 and loses the turn, or answers with a 2: 4, 6, 8.
- **1:** the next player is skipped. **7:** choose the suit; it goes on its own suit or on a 7 (on any card as an option).
- The first empty hand wins the round, whatever the last card. When the pack is empty, the pile is shuffled except its top card.

## Ronda rules used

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

See `src/assets/cards/LICENSE.md` for where each card comes from.

## Dama rules used

Compared across rasderb.com, aujourdhui.ma, nfdnews.com and two Moroccan dama apps. Houses differ; these are the choices made:

- 8 by 8, 12 caps each on the dark squares. Men move and take forwards only. The dame flies, and takes from any distance.
- Taking is compulsory and the longest capture comes first. Taken caps leave the board at the end of the run.
- A man that reaches the last row is turned over and the turn ends there.
- **Nfakh** (on by default): the game lets you forget a capture, and the opponent may blow away that cap, then plays. Without it, only the right captures can be played.
- Win by taking everything or by leaving no move.
- Own choices, not found in the sources: a draw after 40 dame moves without a capture or three times the same position. In a tournament, after a second draw in a row the most caps wins (a dame counts as 3), then whoever did not begin.

## Interface

- `src/styles/ui.css`: menus, sheets and pages. `src/styles/table.css`: the games.
- Two inks with one meaning each: **ivory** is the action to take, **saffron** is what is chosen or whose turn it is. Red is for live matches, Copy and Nfakh. Each game has its own colour, on its tile only.
- Every panel is a `Sheet`: from the bottom edge on a phone, centred on a wide screen, title and buttons always in view. Choices are lines (`Choice`, `Toggle`, `Pick` in `controls.tsx`).
- Reem Kufi is kept for game names, scores and codes. Everything else is Readex Pro.
- Repeating animations change opacity or transform only. No `filter` and no animated `box-shadow` on the table: they are drawn again at every frame.
- What happens on the table (Ronda, Darba, Hez 2, Kant, Nfakh…) is announced by one component, `Call`: a band across the middle with who, what and the points on a zellige star.
- Parchís (`src/game/parchis.ts`, `src/ui/ParchisTable.tsx`): Spanish rules with one die, 5 to come out, 6 again (7 once all pieces are out), three 6s send the last piece home, 20 squares for taking and 10 for the goal, walls of two pieces. The board is drawn in code (`src/ui/parchisArt.tsx`) and turns so that every player has their colour at the bottom; online, the server throws the die.
- Wa7da, called Dernière Carte in French and Last Card in English (`src/game/wahda.ts`, `src/ui/WahdaTable.tsx`): a colour-matching game with 108 cards. The deck is an original drawing made in code (`src/ui/wahdaArt.tsx`), with a different zellige tile for every colour, so it needs no image files. Do not replace it with the artwork or the name of a commercial game.
- Kanza 15 (`src/game/kanza.ts`, `src/ui/KanzaTable.tsx`, `kanzaLayout.ts`, `useKanza.ts`, `src/online/kanzaView.ts`): one card from the hand and one or two from the table make exactly 15. Taking is a choice. Gold is worth its number (ace 10), every other card 1: 100 points in the pack. The last player to make 15 takes what is left. One pack, or several to 101 or 151; a draw is settled by another pack. 2, 3 or 4 players, or 2 against 2. Rules checked against kartamaroc.com and koutchina.app.
