import React from 'react';
// These abstract genre motifs are local placeholders, never downloaded as store art.
const themes = [
  /elden ring|souls|skyrim|dark fantasy/i,
  /cyberpunk|deus ex/i,
  /hollow knight/i,
  /baldur|dragon|warcraft|diablo/i,
  /hades|mythology/i,
  /red dead|western|outlaws/i,
  /forza|need for speed|racing|asphalt|driving|dirt rally/i,
  /outer wilds|starfield|astroneer|space/i,
  /stardew|animal crossing|farming|farm simulator/i,
  /doom|quake|apocalypse/i,
  /portal|robot|mech|titanfall/i,
  /disco elysium|noire|alan wake|detective/i,
  /control|mirror.s edge/i,
  /sifu|street fighter|tekken|kung fu|martial arts/i,
  /horizon zero dawn|forbidden west|jurassic/i,
  /stray|cats?\b/i,
  /witcher|wolf|arctic/i,
  /dead cells|castlevania/i,
  /ori and|wisps/i,
  /tunic|fox/i,
  /celeste|summit|climb/i,
  /journey|desert/i,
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
let shelf = new Map();
export function setShelf(games) {
  shelf = new Map(games.map((g) => [g.id, themes.findIndex((test) => test.test(g.name))]));
}
export function Sleeve({ id, seed }) {
  const n = shelf.get(id);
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
