import { pixelBasedPreset, type TailwindConfig } from 'react-email';

export const site = 'https://gandrius.povilaskirna.com';

/** Where mail apps find the pictures and the font. They need a full address. */
const files = `${site}/email`;
export const picture = (name: string) => `${files}/${name}.png`;

/* The colours of web/src/styles.css. Mail apps don't know CSS variables, so they are written out. */
export const tailwind = {
  presets: [pixelBasedPreset],
  theme: {
    extend: {
      fontFamily: { sans: ['Lexend', "'Trebuchet MS'", 'sans-serif'] },
      colors: {
        amber: '#ffb81c',
        'amber-edge': '#d98e00',
        'on-amber': '#27242b',
        panel: '#ffffff',
        soft: '#f6f4f8',
        ink: '#26242b',
        muted: '#66636d',
        sun: '#fff1d1',
        'sun-ink': '#7a4d00',
      },
    },
  },
} satisfies TailwindConfig;

/**
 * What can't be written on the elements themselves. Apple Mail uses all of it. Others keep the light colours, or make
 * dark ones of their own, and show Trebuchet.
 */
export const styles = `
@font-face {
  font-family: Lexend;
  font-weight: 100 900;
  src: url(${files}/lexend.woff2) format('woff2');
  mso-font-alt: 'Trebuchet MS';
}
* { font-family: Lexend, 'Trebuchet MS', sans-serif; }
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media (prefers-color-scheme: dark) {
  .on-ground, .on-ground > table > tbody > tr > td { background-color: #1b1922 !important; }
  .on-panel { background-color: #26232f !important; }
  .on-soft { background-color: #1b1922 !important; }
  .on-sun { background-color: #40331a !important; }
  .in-ink { color: #f4f1f8 !important; }
  .in-muted { color: #b4aec0 !important; }
  .in-sun { color: #ffd98a !important; }
}
`;
