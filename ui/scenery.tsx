// Drawn once at mount. These shapes are local artwork, never a measurement.
import React from 'react';
function dice(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

export const Nightfall = React.memo(function Nightfall() {
  const rand = dice(182),
    id = React.useId().replace(/[^a-z0-9]/gi, '');
  const fill = (k: string) => 'url(#' + id + k + ')';
  function forest(start: number, end: number, base: number, height: number) {
    let path = '';
    for (let x = start; x < end; x += 2 + rand() * 4) {
      const y = base + Math.sin(x * 0.024) * 7,
        h = (0.14 + rand() * 0.86) * height,
        w = h * 0.16;
      path += 'M' + x + ' ' + (y - h) + 'l' + -w + ' ' + h + 'h' + 2 * w + 'Z';
    }
    return path;
  }
  return (
    <svg className="nightfall" viewBox="0 0 920 430" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={id + 'sky'} x2="0" y2="1">
          <stop stopColor="#342666" />
          <stop offset=".31" stopColor="#8867cd" />
          <stop offset=".56" stopColor="#fa9fa8" />
          <stop offset=".72" stopColor="#d784a5" />
          <stop offset="1" stopColor="#38277b" />
        </linearGradient>
        <radialGradient id={id + 'glow'}>
          <stop stopColor="#ffdbc4" />
          <stop offset="1" stopColor="#ffacb6" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + 'moon'} x2="0" y2="1">
          <stop stopColor="#fff2d5" />
          <stop offset="1" stopColor="#ffbeb8" />
        </linearGradient>
        <linearGradient id={id + 'lake'} x2="0" y2="1">
          <stop stopColor="#efa0b4" />
          <stop offset=".35" stopColor="#8266b6" />
          <stop offset="1" stopColor="#292658" />
        </linearGradient>
        <linearGradient id={id + 'near'} x2=".6" y2="1">
          <stop stopColor="#383075" />
          <stop offset="1" stopColor="#12142f" />
        </linearGradient>
      </defs>
      <rect width="920" height="430" fill={fill('sky')} />
      <circle cx="666" cy="194" r="241" fill={fill('glow')} opacity=".76" />
      {Array.from({ length: 110 }, (_, i) => (
        <circle key={i} cx={rand() * 920} cy={rand() * 160} r={rand() * 1.15 + 0.25} opacity={rand() * 0.65 + 0.25} fill="#fff" />
      ))}
      <g stroke="#ffe7ef" fill="none" strokeWidth=".85" opacity=".55">
        <circle cx="666" cy="161" r="103" />
        <circle cx="666" cy="161" r="110" opacity=".48" />
        <path d="M427 109l124-53m226 31 90-38m-189 17 65-29" />
      </g>
      <circle cx="666" cy="161" r="78" fill={fill('moon')} />
      <g fill="#ffddd4" opacity=".64">
        <path d="M407 154h155l-45-4h-37l-12-6-48 6ZM642 198h201l-74-9h-42ZM670 129h140l-32-4h-65ZM536 179h140l-19-3h-80Z" />
      </g>
      <path
        fill="#996497"
        d="M0 257V100L208 158l45-27 66 23 35-14 68 59 44-13 43 19 28-9 61 33 68-21 28-5 26-17 18-2 38-22 39 10 42-22 63 17v114Z"
      />
      <path
        fill="#705091"
        d="m0 283V188l245-63 81 48 34-12 88 58 14-3 46 22 40-12 48 17 25-8 36 12 65-34 20-1 47-30 23 5 48-29 60-14v141Z"
      />
      <path fill="#4c4081" d="M0 294V156l295 8 53 24 30-3 76 58 77 12 37 15 28 6 12 8 52-10 83-31 27-1 74-44 33 7 43-22v117Z" />
      <path d="M0 280h920v150H0z" fill={fill('lake')} />
      {Array.from({ length: 84 }, (_, i) => {
        const y = rand() * 129;
        return (
          <rect
            key={i}
            x={645 + (rand() - 0.5) * (70 + y * 1.4)}
            y={281 + y}
            width={rand() * 51}
            height={rand() * 2.1 + 0.4}
            rx="1"
            opacity={rand() * 0.7}
            fill="#ffe3bd"
          />
        );
      })}
      <path d="M0 288V210h330l62 17 11 13 57 8 66 30 78 12H0Zm920-81v81H681l48-8 40-23 43-8z" fill="#332d69" />
      <path d={forest(741, 920, 279, 37) + forest(240, 505, 269, 43)} fill="#332d69" />
      <g fill={fill('near')}>
        <path d="M0 430V200l358 35 100 52 51 13 22 12 66 8-102 3-40 15 64 19 78 17 81 56ZM920 198v232H543l89-31 116-25 40-32-48-11-42-5 68-12 60-22Z" />
        <path d={forest(310, 477, 302, 80) + forest(796, 920, 325, 85)} />
      </g>
      <g fill="#201b49" stroke="#201b49" strokeWidth="3">
        <path d="M771 311l5-81h18l9 78h-4l-10-72h-9l-5 77zM766 226h39v7h-39z" />
        <path d="m777 238 21 29-25 32m19-61-18 29 26 32" fill="none" />
        <path d="M772 222v-18l13-9 14 9v18zm-7-17 20-14 23 14z" />
        <path d="M785 191v-24m-22 51v7m44-7v7" />
        <path fill="#ffc89a" strokeWidth="2" d="M774 206h24v10h-24zm8 0v10m8-10v10" />
        <path d="M920 266v164H675l36-20 54-12 18-14 41-8 33-48Z" />
      </g>
      <g fill="#161532">
        <path d={forest(871, 940, 383, 183) + forest(789, 926, 427, 90) + forest(245, 523, 420, 105)} />
      </g>
      <g stroke="#44336c" strokeWidth="2" fill="none" strokeLinecap="round">
        <path d="M538 142q6 0 9 5 4-6 10-6m12-12q5-1 8 4 4-6 8-6m-4 29q4-1 7 3 3-5 7-5" />
      </g>
    </svg>
  );
});
