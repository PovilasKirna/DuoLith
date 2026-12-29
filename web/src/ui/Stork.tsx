export type StorkMood = 'idle' | 'happy' | 'sad';

const BODY = '#F5EFE6';
const SHADE = '#D9D0C3';
const BILL = '#F0532D';
const BILL_SHADE = '#C23A18';
const EYE = '#25242B';

const wings: Record<StorkMood, string> = {
  idle: 'M116 126c-20-18-62-10-74 20L20 176c-4 6 1 10 7 8l12-4-5 8c-3 6 3 9 8 6 40-10 70-30 74-68z',
  sad: 'M116 126c-20-18-62-10-74 20L20 176c-4 6 1 10 7 8l12-4-5 8c-3 6 3 9 8 6 40-10 70-30 74-68z',
  happy:
    'M104 122C88 96 62 74 26 62c-6-2-9 4-5 8l13 11-17-2c-6-1-8 6-3 9l17 8-13 2c-6 1-6 8 0 10 28 10 62 22 90 40z',
};

/** Gandrius. Decorative unless it gets a label. */
export function Stork({
  mood = 'idle',
  size = 200,
  label,
}: {
  mood?: StorkMood;
  size?: number;
  label?: string;
}) {
  const named = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    // biome-ignore lint/a11y/noSvgWithoutTitle: named by aria-label, or hidden
    <svg
      {...named}
      viewBox="0 0 240 262"
      width={size}
      height={Math.round((size * 262) / 240)}
      style={{ flex: 'none' }}
    >
      <rect x="58" y="243" width="124" height="13" rx="6.5" fill="currentColor" opacity=".13" />
      <path
        d="M100 186v58h22M128 188v56h22"
        fill="none"
        stroke={BILL}
        strokeWidth="9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M48 154c0-34 34-50 68-46 34 3 52 24 46 52-5 26-32 38-62 36-32-2-52-18-52-42z" fill={BODY} />
      <path d="M54 172c8 16 26 23 46 24 30 2 57-10 62-36-14 16-60 26-108 12z" fill={SHADE} />
      <g data-part="head">
        <path
          d="M138 140c10-22-2-44 10-78"
          fill="none"
          stroke={BODY}
          strokeWidth="44"
          strokeLinecap="round"
        />
        <circle cx="150" cy="56" r="32" fill={BODY} />
        <path d="M118 100q22 12 45 2" fill="none" stroke="#FFC933" strokeWidth="8" />
        <path d="M118 108q22 12 45 2" fill="none" stroke="#2E9B54" strokeWidth="8" />
        <path d="M118 116q22 12 46 2" fill="none" stroke="#D93A3A" strokeWidth="8" />
        {mood === 'happy' ? (
          <>
            <path d="M176 42l56-16c6-1 7 5 2 8l-56 32z" fill={BILL} />
            <path d="M178 60l46 12c5 2 4 8-2 7l-48-5z" fill={BILL_SHADE} />
          </>
        ) : (
          <>
            <path d="M174 44l60 22c6 3 5 8-1 8l-60 2z" fill={BILL} />
            <path d="M174 62l60 9c3 2 2 3-1 3l-60 4z" fill={BILL_SHADE} />
          </>
        )}
        <Eye mood={mood} />
      </g>
      <path data-part="wing" d={wings[mood]} fill="var(--wing)" />
    </svg>
  );
}

function Eye({ mood }: { mood: StorkMood }) {
  if (mood === 'happy')
    return (
      <path
        data-part="eye"
        d="M139 56q10-13 21 0"
        fill="none"
        stroke={EYE}
        strokeWidth="6"
        strokeLinecap="round"
      />
    );
  if (mood === 'sad')
    return (
      <g data-part="eye">
        <circle cx="150" cy="56" r="10" fill={EYE} />
        <circle cx="152" cy="59" r="2.8" fill="#fff" />
        <path d="M137 42h27v13h-27z" fill={BODY} />
        <path d="M138 55h24" stroke={EYE} strokeWidth="5" strokeLinecap="round" />
      </g>
    );
  return (
    <g data-part="eye">
      <circle cx="150" cy="54" r="9" fill={EYE} />
      <circle cx="153" cy="51" r="3" fill="#fff" />
    </g>
  );
}
