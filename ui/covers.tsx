import React from 'react';

// Distinct local illustrations keep missing covers easy to tell apart without network lookups.
export const Cover = React.memo(function Cover({ seed }) {
  const n = seed % 7;
  const sun = <circle cx={85 + (seed % 64)} cy={29 + (seed % 18)} r={14 + (seed % 18)} fill="#fff2d3" opacity=".88" />;
  const skyline = Array.from({ length: 19 }, (_, i) => {
    const h = 8 + ((seed * (i + 17) * 73) % 54);
    return (
      <g key={i}>
        <rect x={i * 11} y={96 - h} width="10" height={h + 5} fill={i % 2 ? '#161530' : '#272343'} />
        <path
          d={'M' + (i * 11 + 2) + ' ' + (100 - h) + 'h5m-5 4h3m-3 4h6'}
          stroke="#ffd79a"
          strokeWidth="1.6"
          opacity={i % 3 ? 0.75 : 0.25}
        />
      </g>
    );
  });
  return (
    <svg viewBox="0 0 200 100" preserveAspectRatio="xMidYMid slice">
      {Array.from({ length: 15 }, (_, i) => (
        <circle key={i} fill="white" cx={(i * 47 + seed) % 199} cy={(i * 17 + seed) % 47} r={i % 3 ? 0.5 : 1} opacity=".75" />
      ))}
      {n === 0 ? (
        <>
          {sun}
          <path d="M0 65L85 30 130 62 200 42V100H0Z" fill="#201844" opacity=".4" />
          {skyline}
        </>
      ) : n === 1 ? (
        <>
          <g transform="rotate(-19 100 50)">
            <circle cx="100" cy="50" r="36" fill="#ffb59d" />
            <path d="M64 50a36 36 0 0 0 72 0Z" fill="#e88093" />
            <ellipse cx="100" cy="50" rx="76" ry="9" fill="none" stroke="#ffeddc" strokeWidth="5" />
            <ellipse cx="100" cy="50" rx="90" ry="13" fill="none" stroke="#ffeddc" strokeWidth="1" />
            <path d="M64 50a36 36 0 0 1 72 0Z" fill="#ffb59d" />
          </g>
          <circle cx="46" cy="25" r="6" fill="#ffe2c1" />
        </>
      ) : n === 2 ? (
        <>
          {sun}
          <path fill="#1a2348" d="M0 12l17 23 24 6 3 15 22 7 22 37H0ZM200 19l-20 9-7 23-10 2-9 17-28 30h74Z" />
          <path fill="#101229" d="M0 68l48-2 20 9 35 15 6 10H0Zm94 32 41-31 65-3v34ZM90 52h2v34h-2zm-2 0h6v-2h-6zm3-6-5 3h10Z" />
          <path d="M92 54h13l-4 4 4 3H92Z" fill="#ffaf78" />
        </>
      ) : n === 3 ? (
        <>
          <circle cx="100" cy="46" r="34" fill="#ffdeaf" />
          <path fill="#221d44" d="M0 80 31 55 44 59 59 45 82 66 124 48 142 38 175 52 200 34V100H0Z" />
          <path d="M0 66h200v34H0Z" fill="#342654" />
          {Array.from({ length: 11 }, (_, i) => (
            <path
              key={i}
              d={'M' + i * 20 + ' 66l' + (i - 5) * 24 + ' 42M0 ' + (66 + i * i * 0.5) + 'h200'}
              stroke="#b897fe"
              strokeWidth=".65"
              opacity=".75"
            />
          ))}
        </>
      ) : n === 4 ? (
        <>
          {sun}
          <path d="M0 75 200 51V100H0Z" fill="#211e47" />
          <path d="M0 90 200 77V100H0Z" fill="#121530" />
          <g fill="#100f29">
            {[25, 69, 124, 159, 181].map((x, i) => (
              <path
                key={x}
                transform={'translate(' + x + ', ' + (24 + 8 * (i % 3)) + ')'}
                d="M0 0l-10 24h5l-11 19h13v21h6V43h13L5 24h5Z"
              />
            ))}
          </g>
        </>
      ) : n === 5 ? (
        <>
          <circle cx="98" cy="73" r="54" stroke="#f5cbff" fill="none" strokeWidth="1.5" />
          <circle cx="98" cy="73" r="45" stroke="#f5cbff" fill="none" />
          <path d="M0 100V37l49 25 3 8 24 5 4-17h3V48h7V34l8-19 8 19v14h7v10h3l4 17 32-10 21-25L200 32v68Z" fill="#171632" />
          <path d="M94 88V73a4 4 0 0 1 8 0v15l19 12H73Zm-1-36v-9h3v9Zm7 0v-9h3v9Z" fill="#ffd2a7" />
        </>
      ) : (
        <>
          {sun}
          <path d="M0 0L90 58 109 51 144 62 200 32V100H0Z" fill="#13134d" opacity=".4" />
          <path d="M0 35L45 61 54 60 110 83 200 49V100H0Z" fill="#15152f" opacity=".7" />
          <path d="M0 59L96 99 200 71V100H0Z" fill="#0b0d23" opacity=".9" />
        </>
      )}
    </svg>
  );
});
