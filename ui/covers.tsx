import React from 'react';
// Local illustrations are shared by the Player and offline fallbacks.
// Match by title first. IDs differ between the offline preview and a desktop catalogue.
const themes = [
  /elden ring|age of empires|souls|skyrim|dark fantasy/i,
  /cyberpunk|deus ex/i,
  /hollow knight/i,
  /baldur|dragon|warcraft|diablo/i,
  /hades|mythology/i,
  /red dead|western|outlaws/i,
  /forza|need for speed|racing|asphalt|driving|dirt rally/i,
  /outer wilds|starfield|astroneer|space|airportsim/i,
  /stardew|animal crossing|farming|farm simulator/i,
  /call of duty|battlefield|doom|quake|apocalypse/i,
  /portal|robot|mech|titanfall/i,
  /disco elysium|noire|alan wake|detective/i,
  /1000xresist|control|mirror.s edge/i,
  /sifu|street fighter|tekken|kung fu|martial arts/i,
  /horizon zero dawn|forbidden west|jurassic/i,
  /stray|cats?\b/i,
  /witcher|wolf|arctic/i,
  /dead cells|castlevania/i,
  /ori and|wisps/i,
  /tunic|fox/i,
  /celeste|summit|climb/i,
  /11-11: memories retold|journey|desert/i,
  /death stranding|hiking/i,
  /lies of p|clockwork/i,
  /limbo|moonlight/i,
  /fallout|wasteland/i,
  /inside|outlast/i,
  /risk of rain|no man.s sky/i,
  /ghostrunner|ninja/i,
  /sekiro|samurai|tsushima/i,
  /terraria|pixel|minecraft/i,
  /grand theft|saints row/i,
];
// A stable title hash keeps the same cover across machines, duplicate rules
// and the standalone preview. Descriptive metadata may supply a closer match.
const genreSets = [
  [/sports|racing|driving/i, [6]],
  [/strategy|historical/i, [0, 3, 5, 16]],
  [/simulation|casual|farming/i, [8, 19, 21, 30]],
  [/horror|survival/i, [11, 22, 24, 25, 26]],
  [/rpg|role.playing|fantasy/i, [0, 2, 3, 4, 16, 18, 23, 29]],
  [/shoot|fps|action/i, [1, 9, 10, 12, 13, 25, 28]],
  [/puzzle|platform/i, [2, 10, 17, 18, 19, 20, 24, 30]],
];
// Prefer the reference illustrations only for titles they were drawn for.
// Preserve native artwork for the rest of the catalogue and all user overrides.
const illustratedTitles = /^(?:elden ring|cyberpunk 2077|hollow knight|baldur.s gate 3|hades(?: ii| 2)?|red dead redemption 2|forza horizon 5|outer wilds|stardew valley|call of duty|portal 2|disco elysium|control|sifu|horizon zero dawn|stray|the witcher 3|dead cells|ori and|tunic|celeste|journey|death stranding|lies of p|limbo|fallout 4|inside|risk of rain 2|ghostrunner|sekiro|terraria|grand theft auto v)\b/i;
export const hasPrototypeArt = g => illustratedTitles.test(g?.name?.normalize('NFKC').trim() || '');
function illustration(g) {
  const name = String(g.name || '')
    .normalize('NFKC')
    .toLowerCase()
    .trim();
  const match = themes.findIndex((t) => t.test(name));
  if (match >= 0) return match;
  let h = 29;
  for (const ch of name) h = (Math.imul(h, 31) + ch.codePointAt(0)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  const group = genreSets.find(([kind]) => kind.test(g.genre || ''))?.[1];
  return group ? group[h % group.length] : h % 32;
}
let shelf = new Map(),
  keys = new Map();
export const coverKey = (id) => keys.get(id) || String(id);
export function setShelf(games) {
  shelf = new Map(games.map((g) => [g.id, illustration(g)]));
  keys = new Map(games.map((g) => [g.id, String(g.appId || g.id)]));
}
export function IllustratedCover({ id, index, className = '' }) {
  return (
    <div className={'art placeholder illustrated ' + className} aria-hidden="true">
      <Sleeve id={id} index={index} seed={0} />
    </div>
  );
}
export function Sleeve({ id, seed, index }) {
  const n = index ?? shelf.get(id);
  const i = n >= 0 ? n : seed % 32,
    cell = i % 16;
  return (
    <span
      data-cover={i}
      className={'sleeve' + (i >= 16 ? ' alt' : '')}
      style={{ backgroundPosition: ((cell % 4) * 100) / 3 + '% ' + (Math.floor(cell / 4) * 100) / 3 + '%' }}
    />
  );
}
export const coverIndex = id => shelf.get(id);
