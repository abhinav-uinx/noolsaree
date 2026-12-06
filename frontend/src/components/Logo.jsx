import React from 'react';

const NOOL = 'M2 60 C 10 60 16 50 20 38 C 22 32 24 31 24 36 L 23 60 C 25 46 30 34 37 34 C 43 34 44 40 43 48 C 42 54 42 60 47 60 C 52 60 54 50 58 42 C 61 36 66 33 70 34 C 77 36 79 48 74 55 C 69 62 59 60 58 52 C 57 45 62 38 70 36 C 74 35 78 37 82 38 C 86 37 90 33 96 34 C 103 36 105 48 100 55 C 95 62 85 60 84 52 C 83 45 88 38 96 36 C 100 35 104 37 108 38 C 114 36 119 22 122.5 8.5 M 125.4 5.4 C 131 1 140 1.5 148 7 C 154 11 159 13 166 11';
const NEEDLE = 'M118.6 62 L 122 3.4 C 122.2 -0.8 126.8 -0.8 126.7 3.4 L 119.5 62 Z';

/** The "nool" thread wordmark with the needle "l". */
export default function Logo({ width = 112, id = 'nlLogo' }) {
  const h = Math.round(width * 80 / 174);
  return (
    <svg viewBox="-4 -6 174 80" width={width} height={h} aria-hidden="true" style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        <mask id={id}>
          <rect x="-4" y="-6" width="174" height="80" fill="#fff" />
          <ellipse cx="124.4" cy="5.8" rx="0.95" ry="3.2" transform="rotate(6 124.4 5.8)" fill="#000" />
        </mask>
      </defs>
      <path d={NEEDLE} fill="currentColor" mask={`url(#${id})`} />
      <path d={NOOL} fill="none" stroke="currentColor" strokeWidth="1.15" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
