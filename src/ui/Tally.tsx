/** The café count: a stick (7bel) is worth 5, a stone (bount) 1. */
export const Tally = ({ n }: { n: number }) => (
  <span className="tally" aria-hidden="true">
    {Array.from({ length: Math.floor(n / 5) }, (_, i) => <i key={`s${i}`} className="stick" />)}
    {Array.from({ length: n % 5 }, (_, i) => <i key={`b${i}`} className="stone" />)}
  </span>
);
