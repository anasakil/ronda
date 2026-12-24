/** Players drawn in the flat red, blue and yellow of the deck. */
const INK = '#221c20', RED = '#d6222c', BLUE = '#0a7cc4', YELLOW = '#ffd91f', PAPER = '#fffdf8';

const Face = () => (
  <>
    <path d="M30 44c0-16 9-24 20-24s20 8 20 24-8 30-20 30-20-14-20-30z" fill={PAPER} />
    <path d="M38 45q4-3 8 0M54 45q4-3 8 0M50 47l-3 9h5" fill="none" />
    <circle cx="42" cy="48.5" r="1.8" fill={INK} stroke="none" /><circle cx="58" cy="48.5" r="1.8" fill={INK} stroke="none" />
  </>
);
const PEOPLE = [
  // You: blue djellaba with the hood up
  <g key="0">
    <path d="M8 104c0-22 18-30 42-30s42 8 42 30z" fill={BLUE} />
    <path d="M50 6C28 8 18 28 20 50c1 18 10 28 30 34 20-6 29-16 30-34C82 28 72 8 50 6z" fill={BLUE} /><Face />
    <path d="M31 38c2-10 8-15 13-15 3 4 12 6 18 3 4 2 6 7 7 12-8-2-10-5-12-8-8 4-19 3-26 8z" fill={INK} />
    <path d="M44 64q6 5 12 0M50 84v16M42 88l-6 14M58 88l6 14M50 6v9" fill="none" />
  </g>,
  // Samir: white cap and beard
  <g key="1">
    <path d="M12 104c0-20 16-29 38-29s38 9 38 29z" fill={BLUE} /><path d="M42 75l8 14 8-14" fill={YELLOW} /><Face />
    <path d="M30 50c0 20 7 32 20 32s20-12 20-32c-3 7-8 9-11 9-5-4-13-4-18 0-3 0-8-2-11-9z" fill={INK} /><path d="M44 65q6 4 12 0" stroke={PAPER} fill="none" />
    <path d="M28 36c0-14 9-22 22-22s22 8 22 22c-14-6-30-6-44 0z" fill={PAPER} /><path d="M29 33c13-6 29-6 42 0M35 22l4 7M46 17l2 9M57 18l-2 8M66 23l-4 6" fill="none" />
  </g>,
  // Khadija: yellow headscarf
  <g key="2">
    <path d="M10 104c0-20 18-28 40-28s40 8 40 28z" fill={RED} />
    <path d="M50 10c-22 0-30 16-29 36 1 22 8 38 29 42 21-4 28-20 29-42 1-20-7-36-29-36z" fill={YELLOW} /><Face />
    <path d="M30 40c4-12 10-17 20-17s16 5 20 17M26 28c8-9 16-12 24-12M34 78c10 6 22 6 32 0" fill="none" /><path d="M44 64q6 5 12 0q-6-4-12 0z" fill={RED} />
  </g>,
  // Youssef: red tarbouche and moustache
  <g key="3">
    <path d="M12 104c0-20 16-29 38-29s38 9 38 29z" fill={YELLOW} /><path d="M40 76l10 12 10-12" fill={PAPER} /><Face />
    <path d="M36 60c5-5 11-4 14-1 3-3 9-4 14 1-4 5-10 5-14 2-4 3-10 3-14-2z" fill={INK} />
    <path d="M30 35l5-25h30l5 25c-13 5-27 5-40 0z" fill={RED} /><path d="M50 10c10-3 20 0 24 6v18" fill="none" /><path d="M71 32h6l1 9h-8z" fill={INK} />
  </g>,
  // Second woman: blue scarf
  <g key="4">
    <path d="M10 104c0-20 18-28 40-28s40 8 40 28z" fill={YELLOW} />
    <path d="M50 10c-22 0-30 16-29 36 1 22 8 38 29 42 21-4 28-20 29-42 1-20-7-36-29-36z" fill={RED} /><Face />
    <path d="M30 40c3-11 9-17 20-17s17 6 20 17c-8-3-14-8-18-13-4 6-12 11-22 13z" fill={INK} /><path d="M34 78c10 6 22 6 32 0M27 27c7-8 15-11 23-11" fill="none" /><path d="M44 64q6 5 12 0q-6-4-12 0z" fill={RED} />
  </g>,
];

export const Avatar = ({ seat }: { seat: number }) => (
  <svg viewBox="0 0 100 100" aria-hidden="true" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">{PEOPLE[seat]}</svg>
);
