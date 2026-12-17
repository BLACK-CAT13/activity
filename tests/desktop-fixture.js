// Browser-only test fixture. Never copied by Build.ps1 or loaded by the desktop application.
(() => {
  const names = [
    'Elden Ring',
    'Cyberpunk 2077',
    'Hollow Knight',
    'Baldur’s Gate 3',
    'Hades II',
    'Red Dead Redemption 2',
    'Forza Horizon 5',
    'Outer Wilds',
    'Stardew Valley',
    'DOOM Eternal',
    'Portal 2',
    'Disco Elysium',
    'Control',
    'Sifu',
    'Horizon Zero Dawn',
    'No Man’s Sky',
    'The Witcher 3: Wild Hunt',
    'Dead Cells',
    'Ori and the Will of the Wisps',
    'Tunic',
    'Celeste',
    'Journey',
    'Stray',
    'Death Stranding',
    'Lies of P',
    'Limbo',
    'Fallout 4',
    'Inside',
    'Risk of Rain 2',
    'Ghostrunner',
    'Sekiro',
    'Terraria',
  ];
  const games = names.map((name, i) => ({
    id: i + 1 + '|game' + (i + 1) + '.exe',
    appId: String(i + 1),
    name,
    path: 'game' + (i + 1) + '.exe',
    genre: ['Action · RPG', 'RPG', 'Adventure', 'Strategy · RPG'][i % 4],
    year: [2022, 2020, 2017, 2023, 2025, 2018, 2021, 2019][i % 8],
    status: i % 3 ? 'Untested' : 'Confirmed',
    free: i % 3 === 0,
    installed: i % 2 === 0,
    single: true,
    rank: i + 1,
  }));
  const byId = (id) => games.find((x) => x.id === id);
  const date = (offset, hour = 12) => {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    d.setHours(hour, 0, 0, 0);
    return d;
  };
  const stamp = (d) =>
    [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-') +
    ' ' +
    String(d.getHours()).padStart(2, '0') +
    ':00';
  const days = [2, 3.5, 0.75, 4.5, 2.75, 1.25, 3.75];
  const records = games.slice(0, 14).map((g, i) => ({
    id: g.id,
    appId: g.appId,
    name: g.name,
    start: stamp(date(Math.floor(i / 2), i % 2 ? 1 : 4)),
    hours: days[6 - Math.floor(i / 2)] / 2,
    result: i % 3 ? 'Rotation switch' : 'Stopped',
  }));
  const initial = games.slice(0, 6).map((g, i) => ({ id: g.id, minutes: [60, 90, 45, 75, 40, 50][i], locked: i === 2 }));
  const s = {
    current: null,
    stopPolicy: 'off',
    stopAtUtc: null,
    endedByTimer: false,
    queueRevision: 0,
    running: false,
    rotation: false,
    paused: false,
    manualPaused: false,
    profiles: [],
    profileDetails: [],
    monitorKnown: true,
    discord: null,
    queue: structuredClone(initial),
    repeat: true,
    favorites: [games[0].id, games[3].id],
    records,
    stats: {
      hours: days.reduce((n, h) => n + h, 0),
      titles: 14,
      sessions: 14,
      days,
      labels: days.map((_, i) => date(6 - i).toLocaleDateString('en', { weekday: 'short' })),
    },
    settings: { tray: true, real: true, recovery: true, discord: false },
    appVersion: '7.0.0-preview.6',
    catalogueStatus: 'Sample catalogue',
    defaultMinutes: 60,
    metadataStatus: 'Illustrative store data',
    monitorDetail: 'Preview mode',
  };
  const sample = {
    cpu: 26,
    cpuTemp: 54,
    gpu: 45,
    gpuTemp: 61,
    ram: 41,
    ramUsed: 13.1,
    ramTotal: 32,
    vram: 24,
    vramUsed: 2.9,
    vramTotal: 12,
    gpuFanRpm: 0,
    gpuPower: 24,
    cpuName: 'Simulated CPU',
    gpuName: 'Simulated GPU',
    gpuClock: 1534,
    cores: [{ name: 'CPU / Core #1', load: 12 }],
  };
  const preview = !!window.activityDemo;
  const soloTitles = [
    ['Age of Empires II: Definitive Edition', 'Strategy', 2019],
    ['AirportSim', 'Casual · Indie · Simulation', 2023],
    ['Call of Duty', 'Action', 2022],
    ['1000xRESIST', 'Adventure · Indie', 2024],
    ['11-11: Memories Retold', 'Adventure · Casual', 2018],
  ];
  if (preview)
    soloTitles.forEach(([name, genre, year], i) => {
      const number = i + 33;
      games.push({
        name,
        genre,
        year,
        id: number + '|game' + number + '.exe',
        appId: String(number),
        path: 'game' + number + '.exe',
        installed: true,
        rank: number,
        status: 'Untested',
      });
    });
  const profiles = new Map([['Evening', { queue: initial.slice(0, 4), repeat: false, defaultMinutes: 45 }]]);
  const redo = [],
    undo = [],
    requests = [];
  let notes = [],
    seq = 0,
    listener,
    time = 0;
  const send = (type, payload) => listener?.({ data: structuredClone({ type, ...payload }) });
  const current = () => s.queue.findIndex((x) => x.id === s.activeQueueId);
  const state = () => {
    s.upcoming =
      s.stopPolicy === 'game'
        ? []
        : s.queue
            .slice(current() + 1)
            .concat(s.repeat && s.rotation && s.stopPolicy !== 'cycle' ? s.queue.slice(0, current()) : []);
    s.profiles = [...profiles.keys()];
    s.profileDetails = Array.from(profiles, ([name, p]) => ({
      name,
      count: p.queue.length,
      minutes: p.queue.reduce((a, q) => a + q.minutes, 0),
      locked: p.queue.filter((x) => x.locked).length,
      repeat: p.repeat,
      random: p.randomDurations || false,
      titles: p.queue.slice(0, 5).map((q) => byId(q.id).name),
    }));
    const canRestore = (stack) => stack.length > 0 && (!s.rotation || stack.at(-1).queue[current()]?.id === s.activeQueueId);
    s.canUndo = canRestore(undo);
    s.canRedo = canRestore(redo);
    send('state', { state: s });
  };
  const snap = () =>
    structuredClone({
      queue: s.queue,
      repeat: s.repeat,
      defaultMinutes: s.defaultMinutes,
      randomMin: s.randomMin,
      randomMax: s.randomMax,
      randomDurations: s.randomDurations,
      rerollDurations: s.rerollDurations,
    });
  const start = (id, rotate, elapsed = 0) => {
    const duration = rotate ? s.queue.find((q) => q.id === id).minutes * 60 : 0;
    Object.assign(s, {
      activeQueueId: rotate ? id : null,
      endedByTimer: false,
      rotation: rotate,
      running: true,
      paused: false,
      manualPaused: false,
      current: id,
      elapsed,
      duration,
      remaining: rotate ? duration - elapsed : null,
      cpu: 0.61,
      memory: 24.7,
      queueFinished: false,
    });
  };
  const stop = (finished = false) =>
    Object.assign(s, {
      rotation: false,
      running: false,
      activeQueueId: null,
      current: null,
      paused: false,
      manualPaused: false,
      queueFinished: finished,
      stopPolicy: 'off',
      stopAtUtc: null,
      endedByTimer: false,
      elapsed: 0,
      duration: 0,
      remaining: null,
    });
  const finishAtBoundary = () => s.stopPolicy === 'game' || (s.stopPolicy === 'cycle' && current() === s.queue.length - 1);
  const timerStop = () => {
    stop();
    s.endedByTimer = true;
    s.queueRevision++;
  };
  const next = () => {
    if (finishAtBoundary()) return timerStop();
    s.queueRevision++;
    const i = current() + 1;
    if (i < s.queue.length || (s.repeat && s.queue.length > 1)) start(s.queue[i % s.queue.length].id, true);
    else stop(true);
  };
  // Only the offline preview supplies the sample selector. It is never
  // included in the desktop package or sent through the WebView bridge.
  if (preview) {
    const swap = document.querySelector('#swap-sample');
    let solo = false;
    swap?.addEventListener('click', () => {
      solo = !solo;
      stop();
      undo.length = redo.length = 0;
      s.queueRevision++;
      s.queue = solo ? [] : structuredClone(initial);
      s.favorites = solo ? [] : [games[0].id, games[3].id];
      // Put the sampled collection at the front of the installed list.
      const catalogue = solo ? [...games.slice(32), ...games.slice(0, 32)] : games;
      send('catalogue', { games: catalogue });
      start(solo ? games[34].id : s.queue[1].id, !solo, solo ? 57 : 2245);
      if (s.mini) postMessage({ op: 'windowCommand', action: 'expand' });
      send('state', {
        state: {
          page: 'Overview',
          studio: false,
          theater: false,
          board: false,
          editDashboard: false,
          detailId: null,
          coverId: null,
          appearance: false,
          playerSheet: null,
          mixOpen: false,
        },
      });
      state();
      swap.textContent = solo ? 'Load rotation sample' : 'Load solo sample';
    });
  }
  const sampleAt = (i) =>
    send('resources', {
      sample: {
        ...sample,
        cpu: Math.round(26 + Math.sin(i * 0.45) * 6 + Math.sin(i * 0.9) * 9),
        gpu: Math.round(45 + Math.sin(i * 0.2) * 8),
        timestamp: new Date(Date.now() + Math.min(0, i) * 1000).toISOString(),
      },
    });
  const error = (message) => send('error', { message });
  function postMessage(m) {
    const { op, id } = m;
    if (op === 'art') return send('art', { id, url: '' });
    if (!preview) requests.push(m);
    if (op === 'ready') {
      if (preview) start(s.queue[1].id, true, 2245);
      send('catalogue', { games });
      state();
      send('notes', { notes });
      for (let i = -60; i <= 0; i++) sampleAt(i);
      return;
    }
    if (op === 'windowTheme') return;
    if (op === 'windowCommand') {
      if (m.action === 'mini') {
        s.mini = true;
        s.pinned = true;
      }
      if (m.action === 'expand') {
        s.mini = false;
        s.pinned = false;
      }
      if (m.action === 'pin') s.pinned = !s.pinned;
      send('windowState', { mini: !!s.mini, pinned: !!s.pinned });
      return;
    }
    if (m.revision != null && m.revision !== s.queueRevision) return error('The queue changed. Review it and try again.');
    if (
      op === 'insert' &&
      (!byId(id) ||
        s.queue.some((x) => x.id === id) ||
        s.queue.length >= 1000 ||
        m.at <= current() ||
        m.at > s.queue.length ||
        m.activeId !== (s.activeQueueId || ''))
    )
      return error('This game cannot be inserted at that position.');
    if (op.startsWith('notes')) {
      if (op === 'notesRead') return send('notes', { notes });
      if (op === 'notesDelete') notes = notes.filter((x) => x.id !== id);
      else {
        const item = { ...m, id: op === 'notesCreate' ? 'note' + ++seq : id, updatedUtc: new Date().toISOString() };
        delete item.op;
        notes = [item, ...notes.filter((x) => x.id !== item.id)];
      }
      return send('notes', {
        notes,
        message: op === 'notesDelete' ? 'Note deleted' : 'Note saved',
        savedId: op === 'notesUpdate' ? id : null,
      });
    }
    if (op.endsWith('Profile')) {
      if (op === 'saveProfile') profiles.set(m.name, snap());
      if (op === 'renameProfile') {
        profiles.set(m.newName, profiles.get(m.name));
        profiles.delete(m.name);
      }
      if (op === 'deleteProfile') profiles.delete(m.name);
      if (op === 'loadProfile') {
        redo.length = 0;
        if (undo.length >= 20) undo.shift();
        undo.push(snap());
        Object.assign(s, structuredClone(profiles.get(m.name)));
        s.queueRevision++;
      }
      state();
      send('profileResult', { message: 'Saved queues updated' });
      return;
    }
    if (
      [
        'insert',
        'repeat',
        'default',
        'randomConfig',
        'duration',
        'durationLock',
        'add',
        'addMany',
        'mix',
        'fitQueue',
        'clear',
        'remove',
        'shuffle',
        'reorder',
        'randomDurations',
        'bulkDuration',
      ].includes(op)
    ) {
      redo.length = 0;
      if (undo.length >= 20) undo.shift();
      undo.push(snap());
      s.queueRevision++;
      s.queueFinished = false;
    }
    switch (op) {
      case 'start':
        s.queueRevision++;
        start(id, false);
        break;
      case 'sessionTimer':
        if (m.mode === 'after' && (!Number.isInteger(m.minutes) || m.minutes < 1 || m.minutes > 1440))
          return error('Choose 1–1440 minutes.');
        if (
          m.mode !== 'off' &&
          (!s.running ||
            id !== s.current ||
            !['after', 'game', 'cycle'].includes(m.mode) ||
            (!s.rotation && m.mode !== 'after'))
        )
          return error('The current game changed.');
        s.stopPolicy = m.mode;
        s.stopAtUtc = m.mode === 'after' ? Date.now() + m.minutes * 60000 : null;
        break;
      case 'jump':
        if (
          s.paused ||
          !s.rotation ||
          finishAtBoundary() ||
          m.activeId !== s.activeQueueId ||
          !s.queue.some((x) => x.id === id)
        )
          return error('The game cannot be switched.');
        if (id !== s.current) {
          s.queueRevision++;
          start(id, true);
        }
        break;
      case 'rotateFrom':
      case 'rotate':
        if (s.running || s.queue.length < 2 || (op === 'rotateFrom' && !s.queue.some((x) => x.id === id)))
          return error('Choose a queued game to start.');
        s.queueRevision++;
        undo.length = 0;
        redo.length = 0;
        if (s.randomDurations)
          for (const x of s.queue)
            if (!x.locked) x.minutes = s.randomMin + Math.floor(Math.random() * (s.randomMax - s.randomMin + 1));
        start(op === 'rotateFrom' ? id : s.queue[0].id, true);
        break;
      case 'pause':
        s.paused = !s.paused;
        s.manualPaused = s.paused;
        break;
      case 'stop':
        s.queueRevision++;
        stop();
        break;
      case 'next':
        next();
        break;
      case 'favorite':
        s.favorites = s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [...s.favorites, id];
        break;
      case 'mix':
        for (const [i, key] of m.ids.entries()) {
          s.queue.push({
            id: key,
            minutes: Math.floor(m.minutes / m.ids.length) + (i < m.minutes % m.ids.length ? 1 : 0),
            locked: false,
          });
        }
        break;
      case 'add':
      case 'addMany':
        for (const key of m.ids || [id])
          if (!s.queue.some((x) => x.id === key))
            s.queue.push({ id: key, minutes: m.minutes || s.defaultMinutes, locked: false });
        break;
      case 'insert':
        s.queue.splice(m.at, 0, { id: m.id, minutes: m.minutes, locked: false });
        break;
      case 'redo':
        if (redo.length) {
          undo.push(snap());
          Object.assign(s, redo.pop());
        }
        s.queueRevision++;
        break;
      case 'undo':
        if (undo.length) {
          redo.push(snap());
          Object.assign(s, undo.pop());
        }
        s.queueRevision++;
        break;
      case 'repeat':
        s.repeat = m.value;
        break;
      case 'clear':
        s.queue = s.queue.filter((x) => x.id === s.activeQueueId);
        break;
      case 'remove':
        if (m.index === current()) stop();
        s.queue.splice(m.index, 1);
        break;
      case 'shuffle':
        s.queue.splice(current() + 1, Infinity, ...s.queue.slice(current() + 1).sort(() => Math.random() - 0.5));
        break;
      case 'reorder':
        s.queue.splice(m.to, 0, s.queue.splice(m.from, 1)[0]);
        break;
      case 'duration':
        s.queue[m.index].minutes = m.minutes;
        break;
      case 'durationLock':
        s.queue[m.index].locked = m.value;
        break;
      case 'bulkDuration':
        for (const x of s.queue) if (m.ids.includes(x.id)) x.minutes = m.minutes;
        break;
      case 'fitQueue': {
        const future = s.queue.slice(current() + 1),
          unlocked = future.filter((x) => !x.locked);
        const budget = m.minutes - future.reduce((n, x) => n + (x.locked ? x.minutes : 0), 0);
        unlocked.forEach((x, i) => (x.minutes = Math.floor(budget / unlocked.length) + (i < budget % unlocked.length ? 1 : 0)));
        break;
      }
      case 'randomConfig':
        Object.assign(s, { randomMin: m.min, randomMax: m.max, randomDurations: m.enabled, rerollDurations: m.reroll });
        break;
      case 'randomDurations':
        for (const x of s.queue.slice(current() + 1))
          if (!x.locked && (!m.ids.length || m.ids.includes(x.id)))
            x.minutes = m.min + Math.floor(Math.random() * (m.max - m.min + 1));
        break;
      case 'setting':
        s.settings[m.key] = m.value;
        break;
      case 'default':
        s.defaultMinutes = m.minutes;
        break;
      case 'resourceInterval':
        s.resourceSeconds = m.seconds;
        break;
      case 'extendedSensors':
        s.extendedSensors = m.value;
        break;
      default:
        return error('This action requires the Windows desktop app.');
    }
    if (s.rotation) {
      s.duration = s.queue[current()].minutes * 60;
      s.remaining = Math.max(0, s.duration - s.elapsed);
    }
    state();
    if (op === 'addMany' || op === 'fitQueue' || op === 'mix' || op === 'insert') send('queueResult', { op });
  }
  window.chrome = window.chrome || {};
  window.chrome.webview = { addEventListener: (n, f) => (listener = f), removeEventListener: () => {}, postMessage };
  const tick = () => {
    if (s.stopAtUtc && Date.now() >= s.stopAtUtc) {
      timerStop();
      state();
      return;
    }
    time++;
    if (s.running && !s.paused) {
      s.elapsed++;
      if (s.rotation && --s.remaining <= 0) {
        next();
        state();
      } else send('state', { state: { elapsed: s.elapsed, remaining: s.remaining } });
    }
    if (time % (s.resourceSeconds || 1) === 0) sampleAt(time);
  };
  if (!preview) window.fixture = { requests, send, state, s, notes: () => notes, games, tick };
  else setInterval(tick, 1000);
})();
