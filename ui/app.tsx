// Native WebView2 frontend. Standalone mode is a clearly labelled design preview.
const React = window.React;
const {Tools,ActivityData,restoreLibrary}=require('./discovery.tsx');
const ReactDOM = window.ReactDOM;
const R = React;
const { Appearance } = require('./appearance.tsx');
const { themeVars } = require('./visual-system.js');
const { fuzzyScore, normalize } = require('./fuzzy.js');
const { Dashboard, ResourcePanel, FullResources } = require('./dashboard.tsx');
const { RotationSide, SavedQueues, NotesPage } = require('./workspace-tools.tsx');
const { Timing, RandomTimes } = require('./queue-options.tsx');
const { cleanOrder, emptyNote } = require('./workspace-model.js');
const Fragment = ({ children }) => children;
const { Icon, Button, Art, live, post, artCache, artPending, artListeners } = require('./elements.tsx');
const { SessionBar, SessionHero, Weekly, Minutes, Budget } = require('./sessions.tsx');
const { GameTiles, Detail, History, SavedViews, QuickPlay } = require('./collection.tsx');
const { noteChanged, recoverNote, span, rotationTime } = require('./studio-model.js');
const { setShelf } = require('./covers.tsx');
const { loadCovers } = require('./cover-store.tsx');
const { CoverEditor } = require('./cover-editor.tsx');
const { PlayRoom } = require('./player-room.tsx');
const { Studio, MiniPlayer } = require('./desk.tsx');
const { Mast, Home } = require('./console.tsx');
const { Ribbon, QuickMix, QueueTray } = require('./planner.tsx');
const draftKey = live ? 'activity-note-draft-v1' : 'activity-demo-draft-v1';
let games = [
  {
    id: 'bo6',
    name: 'Call of Duty: Black Ops 6',
    short: 'Black Ops 6',
    genre: 'Action · Shooter',
    path: 'sp24/sp24-cod.exe',
    status: 'Confirmed',
  },
  { id: 'cyberpunk', name: 'Cyberpunk 2077', genre: 'Action RPG', path: 'Cyberpunk2077.exe', status: 'Untested' },
  { id: 'elden', name: 'Elden Ring', genre: 'Action RPG', path: 'eldenring.exe', status: 'Untested' },
  { id: 'rdr', name: 'Red Dead Redemption 2', genre: 'Adventure', path: 'RDR2.exe', status: 'Untested' },
  { id: 'bg3', name: 'Baldur’s Gate 3', genre: 'Role-playing', path: 'bg3.exe', status: 'Untested' },
  { id: 'alan', name: 'Alan Wake 2', genre: 'Survival horror', path: 'AlanWake2.exe', status: 'Untested' },
];
setShelf(games);
let byId = new Map(games.map((g) => [g.id, g]));
const game = (id) => byId.get(id) || { id, name: 'Unknown title', genre: '', status: 'Untested' };
const nav = [
  ['Overview', 'layout'],
  ['Library', 'library'],
  ['Favorites', 'heart'],
  ['Rotation', 'repeat'],
  ['History', 'history'],
  ['Resources', 'pulse'],
  ['Notes', 'notes'],
  ['Settings', 'settings'],
];
const types = ['Free to play', 'Single-player', 'Multiplayer', 'Installed (Steam)', 'No sessions yet'];

const defaults = {
  mode: 'Dark',
  hue: 196,
  artStyle: 'Game cover',
  playerCovers: 'Illustrated',
  tint: 0,
  cardTint: 0,
  linkTint: true,
  surfaceHue: null,
  text: 100,
  font: 'System',
  density: 'Comfortable',
  motion: true,
  resourcePalette: 'individual',
  chrome: 'integrated',
};
const storage = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
};
const updatePreference = storage('activity-update-channel', null);
// Player used to inherit a wallpaper and the collapsed state of a sidebar
// that no longer exists. Keep those preferences intact for one-click restore.
const appearanceKey = 'activity-appearance-v7';
const oldTheme = storage('gal-preview-theme', null);
const oldCompact = storage('activity-sidebar-mini', false) === true;
const previousLook =
  oldTheme || oldCompact
    ? {
        theme: { ...defaults, ...oldTheme, playerCovers: 'Originals' },
        sidebarMini: oldCompact,
      }
    : null;
const savedLook = storage(appearanceKey, null);
function previewLook(current) {
  const { motion, text, chrome, resourcePalette, density } = current;
  return { theme: { ...defaults, motion, text, chrome, resourcePalette, density }, sidebarMini: false };
}
function loadAppearance() {
  if (savedLook?.theme) return { theme: { ...defaults, ...savedLook.theme }, sidebarMini: savedLook.sidebarMini === true };
  const theme = { ...defaults, ...oldTheme };
  // Retire the old dark Player preset, with a reversible copy above. Keep
  // user-selected light, OLED and system color modes on upgrade.
  if (theme.mode === 'Dark' && (theme.artStyle === 'Summit' || oldCompact)) return previewLook(theme);
  return { theme: { ...theme, artStyle: defaults.artStyle, playerCovers: defaults.playerCovers }, sidebarMini: false };
}
const initialLook = loadAppearance();
const priorFilter = storage('gal-library-filter', 'All games');
const pad = (n) => String(n).padStart(2, '0');
const fmt = (n) => `${pad(Math.floor(n / 3600))}:${pad(Math.floor((n % 3600) / 60))}:${pad(n % 60)}`;
class App extends R.Component {
  game = game;
  games = () => games;
  appId = (id) => game(id).appId || id;
  known = (id) => byId.has(id);

  rotate = () => {
    if (live) {
      this.setState({ startPending: true });
      post('rotate');
    } else this.next();
  };
  // Slow application state arrives on edits. The host sends a much smaller clock update on other ticks.
  acceptState = (state) =>
    this.setState((s) => {
      const patch = { ...state, ready: true };
      if(state.running&&s.checkpoint){patch.checkpoint=null;if(s.tool==='recovery')patch.tool=null}
      if(state.running&&!s.running)Object.assign(patch,{tracking:{start:state.records?.[0]?.started||new Date().toISOString(),breaks:0}});
      if(state.paused&&!s.paused&&s.tracking)patch.tracking={...s.tracking,breaks:s.tracking.breaks+1};
      if(state.running===false&&s.running&&s.tracking){
        const rows=(state.records||s.records).filter(r=>r.started>=s.tracking.start&&r.ended);
        if(rows.length)patch.recap={rows,breaks:s.tracking.breaks,finished:state.queueFinished,timer:state.endedByTimer};
        patch.tracking=null;
      }
      if (state.appVersion && !s.updateChannel) {
        patch.updateChannel = state.appVersion.includes('-beta.')
          ? 'beta'
          : state.appVersion.includes('-dev.')
            ? 'development'
            : 'stable';
      }
      if (state.queue) {
        const active = state.rotation ? state.queue.findIndex((x) => x.id === state.activeQueueId) : -1;
        const available = new Set(
          state.queue
            .slice(active + 1)
            .filter((x) => !x.locked)
            .map((x) => x.id),
        );
        patch.queueSelected = state.queue.length>1 ? s.queueSelected.filter((id) => available.has(id)) : [];
        if (state.queue.length<2) patch.queueSearch='';
        if (state.queueRevision !== s.queueRevision || state.activeQueueId !== s.activeQueueId) {
          patch.confirmClear = false;
          patch.profileConfirm = null;
        }
      }
      // A completed start or stop advances the host revision even if a
      // worker never became active. Don't leave the queue waiting forever.
      // Partial clock updates and repeated snapshots can't acknowledge it.
      if (
        s.startPending &&
        state.running === false &&
        Number.isInteger(state.queueRevision) &&
        state.queueRevision !== s.queueRevision
      )
        patch.startPending = false;
      if (state.running && !s.running && s.startPending)
        Object.assign(patch, { startPending: false, page: 'Overview', board: false, homeShelf: 'queue', detailId: null });
      return patch;
    });

  constructor(p) {
    super(p);
    this.state = {
      native: live,
      aliases:storage('activity-aliases',{}),preferred:storage('activity-preferred',{}),groups:storage('activity-groups',[]),collection:'',pinned:storage('activity-pins',[]),librarySize:storage('activity-library-size','Medium'),pinRoll:[],tool:null,
      ready: !live,
      lookError: false,
      rotation: false,
      discord: null,
      realGame: '',
      records: [],
      stats: { hours: 0, titles: 0, sessions: 0, days: [0, 0, 0, 0, 0, 0, 0], labels: ['', '', '', '', '', '', ''] },
      memory: null,
      cpu: null,
      remaining: null,
      defaultMinutes: 120,
      catalogueStatus: 'Waiting for native host',
      pageIndex: 0,
      pageSize: storage('gal-page-size', 48),
      pageJump: '1',
      genreFilter: storage('gal-genre', 'All genres'),
      sortOrder: storage('gal-sort', 'Name A–Z'),
      yearFilter: storage('gal-year', ''),
      hideFailed: storage('gal-hide-failed', false),
      selected: [],
      randomOpen: false,
      randomCount: 10,
      randomMinutes: 120,
      randomPreview: null,
      updateChannel: ['stable', 'beta', 'development'].includes(updatePreference) ? updatePreference : '',
      updateStatus: '',
      updateMessage: '',
      queueSearch: '',
      queueFollow: storage('activity-queue-follow', { enabled: true }).enabled !== false,
      queueSelected: [],
      randomMin: 60,
      randomMax: 180,
      randomDurations: false,
      rerollDurations: false,
      randomDraft: null,
      resourceSample: null,
      extendedSensors: true,
      resourceSeconds: 1,
      resourceHistory: [],
      resourceRange: 60,
      resourceStyle: 'line',
      bulkMinutes: 120,
      profileName: '',
      profileChoice: '',
      profileConfirm: null,
      profileRename: false,
      profilePending: false,
      rotationOrder: cleanOrder(storage('activity-rotation-tools', [])),
      sidebarMini: initialLook.sidebarMini,
      notes: live ? [] : storage('activity-preview-notes', []),
      notesReady: !live,
      notesError: '',
      noteDraft: emptyNote(),
      notePending: false,
      metadataStatus: 'Metadata not refreshed',
      page: 'Overview',
      appearance: false,
      theme: initialLook.theme,
      search: '',
      filter: types.includes(priorFilter) ? 'All games' : priorFilter,
      gameType: storage('activity-type', types.includes(priorFilter) ? priorFilter : 'All games'),
      hideQueued: storage('activity-hide-queued', false),
      filtersOpen: false,
      steamOpen: false,
      views: storage('activity-views-v1', []),
      detailId: null,
      coverId: null,
      confirmClear: false,
      queuePending: false,
      editDashboard: false,
      draftError: '',
      queueRevision: 0,
      view: storage('gal-library-view', 'Grid'),
      favorites: storage('gal-preview-favorites', ['bo6', 'elden']),
      queue: storage('gal-preview-queue', [
        { id: 'cyberpunk', minutes: 120 },
        { id: 'elden', minutes: 120 },
        { id: 'rdr', minutes: 120 },
      ]),
      current: 'bo6',
      elapsed: 5058,
      duration: 7200,
      running: true,
      paused: false,
      repeat: true,
      settings: storage('gal-preview-settings', {
        discord: true,
        real: true,
        recovery: true,
        tray: true,
        history: true,
        art: true,
      }),
      toast: '',
      range: '7 days',
      drag: null,
      menu: null,
    };
    if (live) {
      games = [];
      byId.clear();
      Object.assign(this.state, {
        settings: {},
        current: null,
        running: false,
        elapsed: 0,
        duration: 0,
        queue: [],
        favorites: [],
        repeat: true,
      });
    }
  }
  componentDidMount() {
    loadCovers().catch(() => this.toast('Saved covers are unavailable. Check local storage.'));
    if (live) {
      this.receive = (e) => {
        let m = e.data;
        if (typeof m === 'string') {
          try {
            m = JSON.parse(m);
          } catch {
            return;
          }
        }
        if(m.type==='checkpoint'){this.setState({checkpoint:m.id?m:null,tool:m.id?'recovery':null});return}
        if(m.type==='transfer'){try{if(m.library)restoreLibrary(this,m.library);this.toast(m.message)}catch{this.toast('Native data restored. Library preferences could not be read.')}return}
        if (m.type === 'catalogue') {
          games = m.games;
          setShelf(games);
          byId = new Map(games.map((g) => [g.id, g]));
          this.genres = [...new Set(games.flatMap((g) => (g.genre || '').split(' · ').filter(Boolean)))].sort();
          for (const id of Object.keys(artCache)) if (!artCache[id]) delete artCache[id];
          this.setState((s) => ({
            selected: s.selected.filter((id) => byId.has(id)),
            randomPreview: null,
            detailId: byId.has(s.detailId) ? s.detailId : null,
            coverId: byId.has(s.coverId) ? s.coverId : null,
          }));
          this.setState({ metadataStatus: m.metadataStatus || '', chartUtc: m.chartUtc || '' });
        } else if (m.type === 'state') {
          this.acceptState(m.state);
        } else if (m.type === 'updateResult') {
          this.setState((s) => (m.channel === s.updateChannel ? { updateStatus: m.status, updateMessage: m.message } : null));
        } else if (m.type === 'queueResult') {
          this.setState({
            queuePending: false,
            ...(m.op==='planGames'?{tool:null,page:'Rotation',queueSearch:'',queueSelected:[],randomDraft:null}:{}),
            ...(m.op === 'mix' ? { mixOpen: false, mixSeed: null, page: 'Overview', board: false, homeShelf: 'queue' } : {}),
            ...(m.op === 'addMany' ? { selected: [], randomOpen: false, randomPreview: null } : {}),
          });
          this.toast(
            m.persisted === false
              ? 'Queue changed in memory. Saving failed.'
              : m.op==='planGames'?'Smart rotation ready. Undo is available.': m.op === 'mix'
                ? 'Mix added to the queue'
                : m.op === 'fitQueue'
                  ? 'Timing updated. You can undo this change.'
                  : 'Added to rotation queue',
          );
        } else if (m.type === 'profileResult') {
          this.setState((s) => ({
            profilePending: false,
            profileConfirm: null,
            profileRename: false,
            profileName: '',
            profileChoice: s.profiles?.includes(s.profileTarget)
              ? s.profileTarget
              : s.profiles?.includes(s.profileChoice)
                ? s.profileChoice
                : '',
            queueSelected: s.profileOp === 'loadProfile' ? [] : s.queueSelected,
            queueSearch: s.profileOp === 'loadProfile' ? '' : s.queueSearch,
            randomDraft: s.profileOp === 'loadProfile' ? null : s.randomDraft,
          }));
          this.toast(m.message);
        } else if (m.type === 'notes') {
          const recovered = !this.draftRead ? recoverNote(storage(draftKey, null), m.notes || []) : null;
          this.draftRead = true;
          this.setState((s) => ({
            notes: m.notes || [],
            notesReady: true,
            notesError: '',
            notePending: false,
            noteDraft: m.savedId
              ? (m.notes || []).find((n) => n.id === m.savedId) || emptyNote()
              : m.message
                ? emptyNote()
                : recovered || s.noteDraft,
          }));
          if (m.message) this.toast(m.message);
          else if (recovered) this.toast('Draft recovered in Notes');
        } else if (m.type === 'notesError') {
          this.setState({ notesReady: false, notePending: false, notesError: m.message });
          this.toast(m.message);
        } else if (m.type === 'windowState') {
          this.setState({ windowMaximized: !!m.maximized, mini: !!m.mini, miniPinned: !!m.pinned });
        } else if (m.type === 'resources') {
          this.setState((s) => ({ resourceSample: m.sample, resourceHistory: [...s.resourceHistory, m.sample].slice(-3600) }));
        } else if (m.type === 'art') {
          artPending.delete(m.id);
          artCache[m.id] = m.url || '';
          artListeners.forEach((f) => f(m.id, m.url || ''));
        } else if (m.type === 'error') {
          this.setState({ profilePending: false, notePending: false, queuePending: false, startPending: false });
          this.toast(m.message);
        }
      };
      window.chrome.webview.addEventListener('message', this.receive);
      post('ready');
      this.syncChrome();
      this.systemTheme = window.matchMedia('(prefers-color-scheme:dark)');
      this.systemThemeListener = () => {
        this.forceUpdate();
        this.syncChrome();
      };
      this.systemTheme.addEventListener('change', this.systemThemeListener);
    }
    this.timer = setInterval(() => {
      if (!live && this.state.running && !this.state.paused && this.state.elapsed < this.state.duration)
        this.setState((s) => ({ elapsed: s.elapsed + 1 }));
    }, 1000);
    if (!live) {
      const restored = recoverNote(storage(draftKey, null), this.state.notes);
      if (restored) this.setState({ noteDraft: restored });
    }
    this.keys = (e) => {
      if (e.key === 'Escape') this.setState({ appearance: false, menu: null, randomOpen: false });
    };
    window.addEventListener('keydown', this.keys);
  }
  componentWillUnmount() {
    if (live) {
      window.chrome.webview.removeEventListener('message', this.receive);
      this.systemTheme?.removeEventListener('change', this.systemThemeListener);
    }
    clearInterval(this.timer);
    window.removeEventListener('keydown', this.keys);
  }
  componentDidUpdate(prev, old) {
    if (live && old.theme !== this.state.theme) this.syncChrome();
    const s = this.state;
    if(old.recap!==s.recap&&s.recap)this.toast('Session saved');
    if(old.groups!==s.groups||old.aliases!==s.aliases||old.preferred!==s.preferred||old.librarySize!==s.librarySize||old.pinned!==s.pinned){
      try{for(const [k,val] of Object.entries({'groups':s.groups,'aliases':s.aliases,'preferred':s.preferred,'library-size':s.librarySize,'pins':s.pinned}))localStorage.setItem('activity-'+k,JSON.stringify(val))}
      catch{this.toast('Could not save library preferences. Check local storage.')}
    }
    if (old.noteDraft !== s.noteDraft || (!old.notesReady && s.notesReady)) {
      try {
        if (noteChanged(s.noteDraft, s.notes)) localStorage.setItem(draftKey, JSON.stringify(s.noteDraft));
        else if (s.notesReady) localStorage.removeItem(draftKey);
        if (s.draftError) this.setState({ draftError: '' });
      } catch {
        if (!s.draftError) this.setState({ draftError: 'Draft recovery is unavailable. Save before closing.' });
      }
    }
    if (old.page !== s.page || old.board !== s.board) document.querySelector('.shell')?.classList.remove('passed');
    const filtersChanged = [
      'collection','aliases','preferred','groups',
      'search',
      'filter',
      'gameType',
      'hideFailed',
      'genreFilter',
      'yearFilter',
      'hideQueued',
      'sortOrder',
    ].some((k) => old[k] !== s[k]);
    if (filtersChanged) this.setState({pinRoll:[], pageIndex: 0, pageJump: '1', randomPreview: null });
    if ((s.page === 'Library' || s.page === 'Favorites') && old.pageIndex !== s.pageIndex)
      document.querySelector('.main')?.scrollTo({ top: 0 });
    if (old.page !== s.page && s.page !== 'Overview' && s.editDashboard) this.setState({ editDashboard: false });
    if (old.theme !== s.theme || old.sidebarMini !== s.sidebarMini) {
      try {
        localStorage.setItem(appearanceKey, JSON.stringify({ theme: s.theme, sidebarMini: s.sidebarMini }));
        if(s.lookError)this.setState({lookError:false});
      } catch {
        this.setState({lookError:true});
      }
    }
    for (const [prop, key] of [
      ['queue', 'gal-preview-queue'],
      ['favorites', 'gal-preview-favorites'],
      ['settings', 'gal-preview-settings'],
      ['pageSize', 'gal-page-size'],
      ['genreFilter', 'gal-genre'],
      ['sortOrder', 'gal-sort'],
      ['yearFilter', 'gal-year'],
      ['hideFailed', 'gal-hide-failed'],
      ['filter', 'gal-library-filter'],
      ['view', 'gal-library-view'],
      ['views', 'activity-views-v1'],
      ['gameType', 'activity-type'],
      ['hideQueued', 'activity-hide-queued'],
    ])
      if (
        (!live ||
          [
            'pageSize',
            'genreFilter',
            'sortOrder',
            'yearFilter',
            'hideFailed',
            'filter',
            'view',
            'views',
            'gameType',
            'hideQueued',
          ].includes(prop)) &&
        old[prop] !== this.state[prop]
      ) {
        try {
          localStorage.setItem(key, JSON.stringify(this.state[prop]));
        } catch {
          this.toast('Could not save this preference. Check local storage.');
        }
      }
    if (
      this.state.page === 'Overview' &&
      (old.page !== 'Overview' ||
        old.queueRevision !== s.queueRevision ||
        old.activeQueueId !== this.state.activeQueueId ||
        old.queueFinished !== this.state.queueFinished ||
        old.rotation !== this.state.rotation ||
        old.queueFollow !== this.state.queueFollow) &&
      this.state.queueFollow
    ) {
      requestAnimationFrame(() => {
        const list = document.querySelector('.overview-queue');
        if (!list) return;
        const active = list.querySelector('.queue-current');
        if (active) {
          const top = active.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
          list.scrollTo({
            top: Math.max(0, top - list.clientHeight / 2 + active.offsetHeight / 2),
            behavior:
              this.state.theme.motion && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto',
          });
        } else if (this.state.queueFinished) list.scrollTop = list.scrollHeight;
        else list.scrollTop = 0;
      });
    }
  }
  syncChrome() {
    const t = this.state.theme,
      dark =
        t.mode === 'Dark' ||
        t.mode === 'OLED' ||
        (t.mode === 'System' && window.matchMedia('(prefers-color-scheme:dark)').matches);
    const v = themeVars(t, dark);
    post('windowTheme', { dark, integrated: t.chrome !== 'native', caption: v['--canvas'], foreground: v['--fg'] });
  }
  theme = (k, v) => this.setState((s) => ({ theme: { ...s.theme, [k]: v } }));
  toast = (message) => {
    clearTimeout(this.toastTimer);
    this.setState({ toast: message });
    this.toastTimer = setTimeout(() => this.setState({ toast: '' }), 2700);
  };
  profileAction = (op, payload) => {
    if (!live) {
      this.toast('Saved queue operations require the desktop host');
      return;
    }
    this.setState({ profilePending: true, profileOp: op, profileTarget: payload.newName || payload.name });
    post(op, payload);
  };
  noteAction = (op, payload) => {
    if (live) {
      this.setState({ notePending: true });
      post(op, payload);
      return;
    }
    this.setState((s) => {
      let item = {
          ...payload,
          id: op === 'notesCreate' ? crypto.randomUUID().replace(/-/g, '') : payload.id,
          updatedUtc: new Date().toISOString(),
        },
        notes =
          op === 'notesDelete'
            ? s.notes.filter((n) => n.id !== payload.id)
            : [item, ...s.notes.filter((n) => n.id !== item.id)];
      try {
        localStorage.setItem('activity-preview-notes', JSON.stringify(notes));
      } catch {}
      return { notes, noteDraft: op === 'notesUpdate' ? item : emptyNote() };
    });
  };
  setRotationOrder = (order) => {
    const rotationOrder = cleanOrder(order);
    this.setState({ rotationOrder });
    try {
      localStorage.setItem('activity-rotation-tools', JSON.stringify(rotationOrder));
    } catch {}
  };
  toggleSidebar = () => this.setState((s) => ({ sidebarMini: !s.sidebarMini }));
  go = (page) =>
    this.setState({
      page,
      tool:null,
      theater: false,
      studio: false,
      playerSheet: null,
      board: false,
      editDashboard: false,
      detailId: null,
      coverId: null,
      confirmClear: false,
      profileConfirm: null,
      profileRename: false,
      profileName: '',
      drag: null,
      randomOpen: false,
      appearance: false,
      menu: null,
      ...(page === 'Library' || page === 'Favorites' ? { pageIndex: 0, pageJump: '1', selected: [], randomPreview: null } : {}),
    });
  fav = (id) =>
    live
      ? post('favorite', { id })
      : this.setState((s) => ({
          favorites: s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [...s.favorites, id],
        }));
  add = (id) => {
    if (live) {
      post('add', { id });
      return;
    }
    if (this.state.queue.some((x) => x.id === id)) {
      this.toast('Already in the preview queue');
      return;
    }
    this.setState((s) => ({ queue: [...s.queue, { id, minutes: 120 }] }));
    this.toast('Added to preview queue');
  };
  start = (id) => {
    if (live) {
      this.setState({ startPending: true });
      post('start', { id });
      return;
    }
    this.setState({ current: id, elapsed: 0, duration: 7200, running: true, paused: false, page: 'Overview', menu: null });
    this.toast('Demo session started · No Discord connection');
  };
  next = () => {
    if (live) {
      post('next');
      return;
    }
    const q = this.state.queue;
    if (!q.length) return this.toast('Add a game to the queue first');
    this.setState((s) => ({
      current: q[0].id,
      duration: q[0].minutes * 60,
      elapsed: 0,
      running: true,
      paused: false,
      queue: s.repeat ? [...q.slice(1), q[0]] : q.slice(1),
    }));
    this.toast('Preview switched to ' + game(q[0].id).name);
  };
  reorder = (from, to) => {
    if (
      !Number.isInteger(from) ||
      from === to ||
      from < 0 ||
      to < 0 ||
      from >= this.state.queue.length ||
      to >= this.state.queue.length
    )
      return;
    if (live) {
      post('reorder', { from, to, revision: this.state.queueRevision });
      return;
    }
    this.setState((s) => {
      const q = s.queue.slice();
      q.splice(to, 0, q.splice(from, 1)[0]);
      return { queue: q, drag: null };
    });
  };
  setMinutes = (index, v) =>
    live
      ? post('duration', { index, revision: this.state.queueRevision, minutes: Math.max(1, Math.min(1440, Number(v) || 1)) })
      : this.setState((s) => ({
          queue: s.queue.map((q, i) => (i === index ? { ...q, minutes: Math.max(1, Math.min(1440, Number(v) || 1)) } : q)),
        }));
  toggle = (k) =>
    live
      ? post('setting', { key: k, value: !this.state.settings[k] })
      : this.setState((s) => ({ settings: { ...s.settings, [k]: !s.settings[k] } }));
  header(title, sub, action) {
    return (
      <div className="page-header">
        <div>
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
        {action}
      </div>
    );
  }
  queueRows(edit = false) {
    const s = this.state;
    const inputs = [
      edit,
      games,
      s.queue,
      s.queueSelected,
      s.queuePending,
      s.queueSearch,
      s.activeQueueId,
      s.queueFinished,
      s.rotation,
      s.drag,
      s.paused,
      edit ? 0 : s.elapsed,
      edit ? 0 : s.duration,
    ];
    if (this.queueCache && inputs.every((value, i) => this.queueCache.inputs[i] === value)) return this.queueCache.node;
    const node = this.renderQueueRows(edit);
    this.queueCache = { inputs, node };
    return node;
  }
  renderQueueRows(edit = false) {
    let q = this.state.queue,
      active = this.state.rotation ? q.findIndex((x) => x.id === this.state.activeQueueId) : -1;
    if (edit && q.length && this.state.queueSearch && !q.some((x) => fuzzyScore(game(x.id), this.state.queueSearch)))
      return (
        <div className="empty">
          <strong>No matching games in the queue</strong>
          <Button onClick={() => this.setState({ queueSearch: '' })}>Clear search</Button>
        </div>
      );
    return q.length ? (
      <div className={'queue-list ' + (!edit ? 'overview-queue' : '')}>
        {q.map((x, i) =>
          edit && this.state.queueSearch && !fuzzyScore(game(x.id), this.state.queueSearch) ? null : (
            <div
              key={x.id}
              className={
                'queue-row ' +
                (this.state.drag === i ? 'dragging ' : '') +
                (i === active
                  ? 'queue-current'
                  : this.state.queueFinished || (active >= 0 && i < active)
                    ? 'queue-completed'
                    : '')
              }
              draggable={edit && q.length>1 && (!live || !this.state.rotation || i > active)}
              onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', String(i));
                this.setState({ drag: i });
              }}
              onDragEnd={() => this.setState({ drag: null })}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!edit) return;
                if (this.state.drag !== null && i > active && this.state.drag > active) this.reorder(this.state.drag, i);
              }}
            >
              {edit ? q.length>1 && (
                <span className="grip" title="Drag to reorder">
                  <Icon name="grip" size={16} />
                </span>
              ) : (
                <span className="row-position">
                  {i === active ? (
                    <Icon name="pulse" size={17} />
                  ) : i < active || this.state.queueFinished ? (
                    <Icon name="check" size={14} />
                  ) : (
                    pad(i + 1)
                  )}
                </span>
              )}
              <Art id={x.id} />
              {edit && q.length>1 && (
                <input
                  type="checkbox"
                  aria-label={'Select ' + game(x.id).name + ' in queue'}
                  disabled={i <= active || !!x.locked}
                  checked={this.state.queueSelected.includes(x.id)}
                  onChange={() =>
                    this.setState((v) => ({
                      queueSelected: v.queueSelected.includes(x.id)
                        ? v.queueSelected.filter((y) => y !== x.id)
                        : [...v.queueSelected, x.id],
                    }))
                  }
                />
              )}
              <div className="queue-label">
                <strong>
                  {game(x.id).name}
                  {edit && i === active && <span className="current-mark">Current</span>}
                </strong>
                {edit ? (
                  <div className="duration-field">
                    <Minutes
                      label={'Minutes for ' + game(x.id).name}
                      value={x.minutes}
                      disabled={x.locked || i < active || this.state.queuePending}
                      onCommit={(v) => this.setMinutes(i, v)}
                    />{' '}
                    min{' '}
                    <button
                      type="button"
                      className="duration-lock"
                      aria-label={(x.locked ? 'Unlock ' : 'Lock ') + game(x.id).name + ' duration'}
                      aria-pressed={!!x.locked}
                      onClick={() =>
                        live
                          ? post('durationLock', { index: i, revision: this.state.queueRevision, value: !x.locked })
                          : this.setState((s) => ({
                              queue: s.queue.map((v, j) => (i === j ? { ...v, locked: !v.locked } : v)),
                            }))
                      }
                    >
                      <Icon name={x.locked ? 'lock':'unlock'} size={13}/> {x.locked ? 'Locked' : 'Lock'}
                    </button>
                  </div>
                ) : (
                  <span>
                    {i === active
                      ? this.state.paused
                        ? 'Paused'
                        : 'Running'
                      : this.state.queueFinished || (active >= 0 && i < active)
                        ? 'Completed'
                        : i === active + 1
                          ? 'Next'
                          : 'Queued'}
                    {x.locked ? ' · Locked' : ''}
                  </span>
                )}
                {!edit && i === active && (
                  <div className="queue-progress">
                    <div className="progress">
                      <div
                        style={{
                          width:
                            (this.state.duration ? Math.min(100, (100 * this.state.elapsed) / this.state.duration) : 0) + '%',
                        }}
                      />
                    </div>
                    <span>
                      {fmt(this.state.elapsed)} / {fmt(this.state.duration)}
                    </span>
                  </div>
                )}
              </div>
              {edit ? (
                <div className="queue-actions">
                  {i > active + 1 && (
                    <button
                      className="icon-btn"
                      aria-label={'Move ' + game(x.id).name + ' to next'}
                      title="Play next"
                      onClick={() => this.reorder(i, active + 1)}
                    >
                      <Icon name="pin" size={15} />
                    </button>
                  )}
                  {q.length>1 && <><button
                    className="icon-btn"
                    title="Move up"
                    aria-label={'Move ' + game(x.id).name + ' up'}
                    disabled={i === 0 || (live && this.state.rotation && i <= active + 1)}
                    onClick={() => this.reorder(i, i - 1)}
                  >
                    <Icon name="up" size={15} />
                  </button>
                  <button
                    className="icon-btn"
                    title="Move down"
                    aria-label={'Move ' + game(x.id).name + ' down'}
                    disabled={i === q.length - 1 || (live && this.state.rotation && i <= active)}
                    onClick={() => this.reorder(i, i + 1)}
                  >
                    <Icon name="down" size={15} />
                  </button></>}
                  <button
                    className="icon-btn"
                    title="Remove"
                    aria-label={'Remove ' + game(x.id).name}
                    onClick={() =>
                      live
                        ? post('remove', { index: i, revision: this.state.queueRevision })
                        : this.setState((s) => ({ queue: s.queue.filter((_, j) => j !== i) }))
                    }
                  >
                    <Icon name="close" size={16} />
                  </button>
                </div>
              ) : (
                <span className="queue-index">{span(x.minutes * 60)}</span>
              )}
            </div>
          ),
        )}
      </div>
    ) : (
      <div className="empty">
        <Icon name="repeat" size={28} />
        <strong>Nothing queued</strong>
        <span>Add a title from your library.</span>
        <Button icon="plus" onClick={() => this.go('Library')}>
          Browse library
        </Button>
      </div>
    );
  }
  overview() {
    const s = this.state,
      { total, rest } = rotationTime(s);
    return (
      <Fragment>
        {this.header(
          'My dashboard',
          new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
          <div className="page-tools">
            <Button icon="home" onClick={() => this.go('Overview')}>
              Back home
            </Button>
            <Button
              icon="sliders"
              aria-label={s.editDashboard ? 'Done' : 'Customize dashboard'}
              aria-pressed={s.editDashboard}
              onClick={() => this.setState({ editDashboard: !s.editDashboard })}
            >
              {s.editDashboard ? 'Done' : 'Customize dashboard'}
            </Button>
            <Button icon="plus" kind="primary" onClick={() => this.go('Library')}>
              Browse games
            </Button>
          </div>,
        )}
        {live && s.realGame && (
          <div className="real-banner">
            {games.find((g) => g.name === s.realGame) ? (
              <Art id={games.find((g) => g.name === s.realGame).id} />
            ) : (
              <Icon name="game" />
            )}
            <div>
              <strong>Real game detected: {s.realGame}</strong>
              <span>
                {s.manualPaused
                  ? 'Manually paused. Resume when ready.'
                  : s.paused
                    ? 'Paused while the game is running.'
                    : s.settings.real
                      ? 'Monitoring active; pause will apply on the next tick.'
                      : 'Automatic pause is disabled.'}
              </span>
            </div>
            <Button onClick={() => this.go('Settings')}>Diagnostics</Button>
          </div>
        )}
        <Dashboard
          edit={s.editDashboard}
          widgets={{
            activity: <SessionHero app={this} game={game} />,
            queue: (
              <section className="panel upcoming">
                <div className="panel-heading">
                  <div>
                    <h2>Rotation queue</h2>
                    <p>
                      {s.rotation
                        ? 'Game ' + (s.queue.findIndex((x) => x.id === s.activeQueueId) + 1) + ' of ' + s.queue.length
                        : s.queue.length + ' in queue'}{' '}
                      <span className="mid-dot">·</span> {span(s.rotation ? rest : total)} {s.rotation ? 'left' : ''}{' '}
                      {s.repeat && <Icon name="repeat" size={13} />}
                    </p>
                  </div>
                  <Button icon="plus" onClick={() => this.go('Library')}>
                    Add game
                  </Button>
                </div>
                {this.queueRows()}
                <div className="queue-footer">
                  <label className="small muted">
                    <input
                      type="checkbox"
                      checked={this.state.queueFollow}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        this.setState({ queueFollow: enabled });
                        try {
                          localStorage.setItem('activity-queue-follow', JSON.stringify({ enabled }));
                        } catch {}
                      }}
                    />{' '}
                    Follow active game
                  </label>
                  <button className="text-button queue-link" onClick={() => this.go('Rotation')}>
                    Manage rotation <Icon name="arrow" size={15} />
                  </button>
                </div>
              </section>
            ),
            stats: <Weekly app={this} />,
            quickPlay: <QuickPlay app={this} game={game} />,
            recent: (
              <section className="panel recent">
                <div className="panel-heading">
                  <h2>Recent sessions</h2>
                  <button className="text-button" onClick={() => this.go('History')}>
                    View history <Icon name="arrow" size={15} />
                  </button>
                </div>
                <div className="recent-list">
                  {live ? (
                    s.records.slice(0, 3).map((r, i) => (
                      <div className="recent-row" key={i}>
                        <Art id={r.id} />
                        <div>
                          <strong>{r.name}</strong>
                          <span>{r.start}</span>
                        </div>
                        <b>{r.hours == null ? '—' : r.hours.toFixed(1) + ' h'}</b>
                        <span className="small muted">{r.result}</span>
                      </div>
                    ))
                  ) : (
                    <span className="muted">No local records in preview.</span>
                  )}
                </div>
                <p className="footnote">Local records only, not verified gameplay.</p>
              </section>
            ),
            resources: (
              <ResourcePanel
                sample={s.resourceSample}
                history={s.resourceHistory}
                live={live}
                onDetails={() => this.go('Resources')}
                extended={s.extendedSensors}
                onExtended={(value) => (live ? post('extendedSensors', { value }) : this.setState({ extendedSensors: value }))}
              />
            ),
            cpu: (
              <ResourcePanel
                metric="cpu"
                sample={s.resourceSample}
                history={s.resourceHistory}
                live={live}
                extended={s.extendedSensors}
                onExtended={(value) => (live ? post('extendedSensors', { value }) : this.setState({ extendedSensors: value }))}
              />
            ),
            ram: <ResourcePanel metric="ram" sample={s.resourceSample} history={s.resourceHistory} live={live} />,
            gpu: <ResourcePanel metric="gpu" sample={s.resourceSample} history={s.resourceHistory} live={live} />,
            vram: <ResourcePanel metric="vram" sample={s.resourceSample} history={s.resourceHistory} live={live} />,
            temperature: <ResourcePanel metric="gpuTemp" sample={s.resourceSample} history={s.resourceHistory} live={live} />,
            power: <ResourcePanel metric="gpuPower" sample={s.resourceSample} history={s.resourceHistory} live={live} />,
            app: <ResourcePanel metric="appMemory" sample={s.resourceSample} history={s.resourceHistory} live={live} />,
          }}
        />
      </Fragment>
    );
  }
  selectGame = (id) =>
    this.setState((s) => ({ selected: s.selected.includes(id) ? s.selected.filter((x) => x !== id) : [...s.selected, id] }));
  unique(list) {
    const seen = new Set();
    return list.filter((g) => {
      const key = g.appId || g.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
  filtered(favorite = false) {
    const s = this.state,
      needle = normalize(s.search),
      key = JSON.stringify([
        favorite,s.collection,s.aliases,s.preferred,s.groups,
        needle,
        s.filter,
        s.hideFailed,
        s.genreFilter,
        s.yearFilter,
        s.sortOrder,
        s.favorites,
        s.gameType,
        s.hideQueued,
        s.hideQueued ? s.queueRevision : 0,
      ]);
    if (
      this.filteredCache &&
      this.filteredCache.games === games &&
      this.filteredCache.key === key &&
      this.filteredCache.records === s.records &&
      (!s.hideQueued || this.filteredCache.queue === s.queue)
    )
      return this.filteredCache.list;
    const grouped=new Set(s.groups.find(x=>x.name===s.collection)?.ids||[]);
    const score = g=>needle&&normalize(s.aliases[g.appId||g.id]||'').includes(needle)?115:fuzzyScore(g,needle);
    const favorites = new Set(s.favorites),
      used = new Set(s.queue.map((x) => this.appId(x.id)));
    const recent = new Map();
    for (const r of s.records) {
      const key = r.appId || r.id;
      if (!recent.has(key)) recent.set(key, recent.size);
    }
    let list = games.filter(
      (g) =>
        (!s.collection||grouped.has(g.appId||g.id))&&(!favorite || favorites.has(g.id)) &&
        (!needle || score(g) > 0) &&
        (s.filter === 'All games' || (s.filter === 'Favorites' && favorites.has(g.id)) || s.filter === g.status) &&
        (s.gameType === 'All games' ||
          (s.gameType === 'Free to play' && g.free) ||
          (s.gameType === 'Single-player' && g.single) ||
          (s.gameType === 'Multiplayer' && g.multi) ||
          (s.gameType === 'Installed (Steam)' && g.installed) ||
          (s.gameType === 'No sessions yet' && !recent.has(g.appId || g.id))) &&
        (!s.hideQueued || !used.has(g.appId || g.id)) &&
        (!s.hideFailed || g.status !== 'Failed') &&
        (s.genreFilter === 'All genres' ||
          (s.genreFilter === 'Uncategorized' && !g.genre) ||
          (g.genre || '').split(' · ').includes(s.genreFilter)) &&
        (!s.yearFilter || String(g.year) === s.yearFilter),
    );
    if (s.sortOrder === 'Recent sessions')
      list = list
        .filter((g) => recent.has(g.appId || g.id))
        .sort((a, b) => recent.get(a.appId || a.id) - recent.get(b.appId || b.id));
    else if (s.sortOrder === 'Popular (Steam)') list = list.filter((g) => g.rank > 0).sort((a, b) => a.rank - b.rank);
    else if (s.sortOrder === 'Trending (Steam)')
      list = list.filter((g) => g.rank > 0 && g.trend > 0).sort((a, b) => b.trend - a.trend || a.rank - b.rank);
    else if (s.sortOrder === 'Top sellers (Steam)') list = list.filter((g) => g.seller > 0).sort((a, b) => a.seller - b.seller);
    else if (s.sortOrder === 'Critic score')
      list = list.filter((g) => g.critic > 0).sort((a, b) => b.critic - a.critic || a.name.localeCompare(b.name));
    else if (s.sortOrder === 'Newest')
      list = list.filter((g) => g.year > 0).sort((a, b) => b.year - a.year || a.name.localeCompare(b.name));
    else list.sort((a, b) => (needle ? score(b) - score(a) : 0) || a.name.localeCompare(b.name));
    const best=new Map();
    for(const g of list){let k=g.appId||g.id,old=best.get(k);if(!old||s.preferred[k]===g.id||(!s.preferred[k]&&g.installed&&!old.installed))best.set(k,g)}
    list=[...best.values()];
    this.filteredCache = { games, key, list, records: s.records, queue: s.queue };
    return list;
  }
  bulkAdd(ids, minutes) {
    if (!ids.length) return this.toast('No titles selected');
    if (ids.length > 1000) return this.toast('Select at most 1000 titles at a time.');
    if (live) {
      this.setState({ queuePending: true });
      post('addMany', { ids, minutes });
      return;
    } else
      this.setState((s) => {
        const taken = new Set(s.queue.map((x) => game(x.id).appId || x.id));
        return {
          queue: [
            ...s.queue,
            ...this.unique(ids.map(game))
              .filter((g) => !taken.has(g.appId || g.id))
              .map((g) => ({ id: g.id, minutes })),
          ],
        };
      });
    this.setState({ selected: [], randomOpen: false, randomPreview: null });
  }
  randomize(list) {
    const used = new Set(this.state.queue.map((x) => game(x.id).appId || x.id));
    const pool = this.unique(list).filter((g) => !used.has(g.appId || g.id));
    const n = Math.max(1, Math.min(1000, Math.floor(Number(this.state.randomCount) || 1)));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const held=this.state.pinRoll.filter(id=>pool.some(g=>g.id===id)).slice(0,n);
    this.setState({pinRoll:held,randomPreview:[...held,...pool.filter(g=>!held.includes(g.id)).slice(0,n-held.length).map(g=>g.id)]});
  }
  uniqueCount(list) {
    if (this.lastList !== list) {
      this.lastList = list;
      this.titleCount = this.unique(list).length.toLocaleString();
    }
    return this.titleCount;
  }
  library(favorite = false) {
    const s = this.state,
      list = this.filtered(favorite),
      genres = this.genres || [...new Set(games.flatMap((g) => (g.genre || '').split(' · ').filter(Boolean)))].sort(),
      maxPage = Math.max(1, Math.ceil(list.length / s.pageSize)),
      page = Math.max(0, Math.min(maxPage - 1, s.pageIndex)),
      highlighted=s.view==='Grid'&&!!s.search.trim()&&list.length>0&&list.length<=5,
      pageList = list.slice(highlighted?1:page * s.pageSize, (page + 1) * s.pageSize),
      changePage = (n) =>
        this.setState({
          pageIndex: Math.max(0, Math.min(maxPage - 1, n)),
          pageJump: String(Math.max(1, Math.min(maxPage, n + 1))),
        }),
      reset = () =>
        this.setState({
          search: '',collection:'',
          gameType: 'All games',
          hideQueued: false,
          filter: 'All games',
          genreFilter: 'All genres',
          yearFilter: '',
          hideFailed: false,
          sortOrder: 'Name A–Z',
          pageIndex: 0,
        });
    return (
      <Fragment>
        {this.header(
          favorite ? 'Favorites' : 'Library',
          this.uniqueCount(list) + (list.length===1?' title':' titles'),
          <div className="page-tools">
            <Button icon="bookmark" onClick={()=>this.setState({tool:'collections'})}>Collections</Button>
            <Button icon="check" onClick={()=>this.setState({tool:'health'})}>Game health</Button>
            {live && (
              <Button icon="disk" aria-expanded={s.steamOpen} onClick={() => this.setState({ steamOpen: !s.steamOpen })}>
                Steam tools
              </Button>
            )}
            <Button icon="refresh" onClick={() => (live ? post('refresh') : this.toast('Sample catalogue only'))}>
              Refresh library
            </Button>
          </div>,
        )}
        <div className="library-toolbar">
          <div className="search-box">
            <Icon name="search" />
            <input
              id="game-search" maxLength={140} onKeyDown={e=>{if(e.key==='Enter'&&list.length&&s.search.trim())this.setState({detailId:list[0].id})}}
              aria-label="Search games"
              placeholder="Search titles, genres, publisher or paths"
              value={s.search}
              onChange={(e) => this.setState({ search: e.target.value, pageIndex: 0 })}
            />
            {s.search && (
              <button
                className="icon-btn"
                aria-label="Clear search"
                onClick={() => this.setState({ search: '', pageIndex: 0 })}
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </div>
          <Button icon="sliders" aria-expanded={s.filtersOpen} onClick={() => this.setState({ filtersOpen: !s.filtersOpen })}>
            Filters
            {[
              s.genreFilter !== 'All genres',
              s.gameType !== 'All games',
              !!s.yearFilter,
              s.hideQueued,
              s.hideFailed,
              s.sortOrder !== 'Name A–Z',
            ].filter(Boolean).length
              ? ' · On'
              : ''}
          </Button>
          <Button
            icon="shuffle"
            aria-expanded={s.randomOpen}
            onClick={() => this.setState({ randomOpen: !s.randomOpen, pinRoll:[],randomPreview: null, randomMinutes: s.defaultMinutes })}
          >
            Random selection
          </Button>
          <div className="segmented">
            {['Grid', 'List'].map((v) => (
              <button
                title={v + ' view'}
                aria-label={v + ' view'}
                key={v}
                className={s.view === v ? 'selected' : ''}
                onClick={() => this.setState({ view: v })}
              >
                <Icon name={v.toLowerCase()} size={17} />
              </button>
            ))}
          </div>
        </div>
        <div className="filter-row">
          <div className="filters">
            {['All games', ...(favorite ? [] : ['Favorites']), 'Confirmed', 'Untested', 'Failed'].map((f) => (
              <button
                className={
                  'filter ' + (s.filter === f || (favorite && f === 'All games' && s.filter === 'Favorites') ? 'selected' : '')
                }
                key={f}
                onClick={() => this.setState({ filter: f, hideFailed: f === 'Failed' ? false : s.hideFailed, pageIndex: 0 })}
              >
                {favorite && f === 'All games' ? 'All favorites' : f}
              </button>
            ))}
          </div>
          <div className="selection-actions">
            <select aria-label="Cover size" value={s.librarySize} onChange={e=>this.setState({librarySize:e.target.value})}>{['Small','Medium','Large'].map(v=><option value={v} key={v}>{v} covers</option>)}</select>
            <button
              className="text-button"
              onClick={() => this.setState({ selected: [...new Set([...s.selected, ...pageList.map((g) => g.id)])] })}
            >
              Select page
            </button>
            <button
              className="text-button"
              onClick={() => {
                const ids = this.unique(list).map((g) => g.id);
                if (ids.length > 1000) return this.toast('Narrow filters to 1000 titles or fewer.');
                this.setState({ selected: ids });
              }}
            >
              Select filtered
            </button>
          </div>
        </div>
        {([s.collection,s.gameType!=='All games'&&s.gameType,s.genreFilter!=='All genres'&&s.genreFilter,s.yearFilter,s.hideFailed&&'Hide failed',s.hideQueued&&'Hide queued',s.sortOrder!=='Name A–Z'&&s.sortOrder].some(Boolean))&&<div className="active-search">{[s.collection,s.gameType!=='All games'&&s.gameType,s.genreFilter!=='All genres'&&s.genreFilter,s.yearFilter,s.hideFailed&&'Hide failed',s.hideQueued&&'Hide queued',s.sortOrder!=='Name A–Z'&&s.sortOrder].filter(Boolean).join('  ·  ')} <button className="text-button" onClick={reset}>Clear filters</button></div>}
        {s.selected.length > 0 && (
          <div className="bulk-strip">
            <strong>{s.selected.length} selected</strong><Button icon="bookmark" onClick={()=>this.setState({tool:'collections'})}>Collect</Button>
            <Button
              disabled={s.queuePending}
              kind="primary"
              icon="plus"
              onClick={() => this.bulkAdd(s.selected, s.defaultMinutes)}
            >
              Add selected ({s.selected.length})
            </Button>
            <Button onClick={() => this.setState({ selected: [] })}>Deselect</Button>
          </div>
        )}
        {s.filtersOpen && (
          <section className="panel filter-sheet">
            <div className="discover-tools">
              <label>
                Genre{' '}
                <select
                  aria-label="Genre"
                  value={s.genreFilter}
                  onChange={(e) => this.setState({ genreFilter: e.target.value, pageIndex: 0 })}
                >
                  {['All genres', 'Uncategorized', ...genres].map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </label>
              <label>
                Sort{' '}
                <select
                  aria-label="Sort games"
                  value={s.sortOrder}
                  onChange={(e) => this.setState({ sortOrder: e.target.value, pageIndex: 0 })}
                >
                  {[
                    'Name A–Z',
                    'Recent sessions',
                    'Popular (Steam)',
                    'Trending (Steam)',
                    'Top sellers (Steam)',
                    'Critic score',
                    'Newest',
                  ].map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </label>
              <label>
                Type{' '}
                <select aria-label="Game type" value={s.gameType} onChange={(e) => this.setState({ gameType: e.target.value })}>
                  {['All games', ...types].map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
              </label>
              <label>
                Year{' '}
                <input
                  aria-label="Release year"
                  placeholder="Any"
                  type="number"
                  min="1970"
                  max="2100"
                  value={s.yearFilter}
                  onChange={(e) => this.setState({ yearFilter: e.target.value, pageIndex: 0 })}
                />
              </label>
              <label className="inline-check">
                <input
                  type="checkbox"
                  checked={s.hideFailed}
                  onChange={(e) => this.setState({ hideFailed: e.target.checked, pageIndex: 0 })}
                />{' '}
                Hide failed
              </label>
              <label className="inline-check">
                <input
                  type="checkbox"
                  checked={s.hideQueued}
                  onChange={(e) => this.setState({ hideQueued: e.target.checked })}
                />
                Hide queued
              </label>
              <Button onClick={reset}>Reset</Button>
            </div>
            <SavedViews app={this} />
          </section>
        )}
        {live && (s.steamOpen || s.metadataBusy) && (
          <div className="metadata-note">
            <span>{s.metadataStatus || 'Metadata not refreshed'} · Steam only; unknown titles remain uncategorized.</span>
            <Button disabled={s.metadataBusy} onClick={() => post('metadata')}>
              Load next metadata batch
            </Button>
            <Button disabled={s.metadataBusy} onClick={() => post('indexMetadata')}>
              Index Steam metadata
            </Button>
            {s.metadataBusy && <Button onClick={() => post('stopMetadata')}>Stop indexing</Button>}
            <Button onClick={() => post('charts')}>Refresh charts</Button>
            <Button onClick={() => post('installed')}>Scan Steam library</Button>
          </div>
        )}
        {s.randomOpen && (
          <section className="panel random-panel">
            <div className="panel-heading">
              <h2>Random selection</h2>
              <Button onClick={() => this.setState({ randomOpen: false, randomPreview: null })}>Close</Button>
            </div>
            <p className="section-copy">
              Choose from the current filtered results, excluding titles already queued. No duplicate titles.
            </p>
            <div className="discover-tools">
              <label>
                Games{' '}
                <input
                  aria-label="Random game count"
                  type="number"
                  min="1"
                  max="1000"
                  value={s.randomCount}
                  onChange={(e) => this.setState({ randomCount: e.target.value, randomPreview: null })}
                />
              </label>
              <label>
                Minutes each{' '}
                <input
                  aria-label="Random game duration"
                  type="number"
                  min="1"
                  max="1440"
                  value={s.randomMinutes}
                  onChange={(e) => this.setState({ randomMinutes: e.target.value })}
                />
              </label>
              <Button
                disabled={!Number.isInteger(+s.randomCount) || +s.randomCount < 1 || +s.randomCount > 1000}
                onClick={() => this.randomize(list)}
              >
                Preview selection
              </Button>
              <Button
                kind="primary"
                disabled={
                  s.queuePending ||
                  !s.randomPreview?.length ||
                  !Number.isInteger(+s.randomMinutes) ||
                  +s.randomMinutes < 1 ||
                  +s.randomMinutes > 1440
                }
                onClick={() =>
                  this.bulkAdd(s.randomPreview, Math.max(1, Math.min(1440, Math.floor(Number(s.randomMinutes) || 1))))
                }
              >
                Add {s.randomPreview?.length || 0} games
              </Button>
            </div>
            {s.randomPreview && (
              <div className="random-results">
                {s.randomPreview.length
                  ? s.randomPreview.map((id) => (
                      <div key={id}>
                        {game(id).name}
                        <button
                          className="icon-btn" title="Keep on reroll" aria-label={'Pin '+game(id).name} aria-pressed={s.pinRoll.includes(id)} onClick={()=>this.setState({pinRoll:s.pinRoll.includes(id)?s.pinRoll.filter(i=>i!==id):[...s.pinRoll,id]})}><Icon name="bookmark" size={15}/></button>
                        <button
                          aria-label={'Exclude ' + game(id).name}
                          className="icon-btn"
                          onClick={() => this.setState((v) => ({ randomPreview: v.randomPreview.filter((x) => x !== id),pinRoll:v.pinRoll.filter(i=>i!==id) }))}
                        >
                          <Icon name="close" size={14} />
                        </button>
                      </div>
                    ))
                  : 'No eligible games in this pool.'}
              </div>
            )}
          </section>
        )}
        {highlighted&&<div className="best-hit game-card"><button aria-label={'Details for '+list[0].name} draggable onDragStart={e=>e.dataTransfer.setData('application/x-activity-game',list[0].id)} onClick={()=>this.setState({detailId:list[0].id})}><Art id={list[0].id} illustrated/><span><small>Best match</small><b>{list[0].name}</b>{list[0].genre}</span></button>
          <button className={'icon-btn favorite '+(s.favorites.includes(list[0].id)?'hearted':'')} aria-label={'Toggle favorite '+list[0].name} aria-pressed={s.favorites.includes(list[0].id)} onClick={()=>this.fav(list[0].id)}><Icon name="heart"/></button>
          <Button icon="play" kind="primary" disabled={s.running||s.cleanupBlocked} onClick={()=>this.start(list[0].id)}>Start solo</Button>
          <Button icon="queue" onClick={()=>s.queue.some(x=>this.appId(x.id)===this.appId(list[0].id))?this.go('Rotation'):this.add(list[0].id)}>{s.queue.some(x=>this.appId(x.id)===this.appId(list[0].id))?'View queue':'Queue game'}</Button></div>}

        <GameTiles app={this} items={pageList} />
        {highlighted&&list.length===1&&<div className="related-games"><h3 className="similar-caption">Similar games · outside search results</h3>{this.unique(games.filter(x=>this.appId(x.id)!==this.appId(list[0].id)&&((x.genre||'').split(' · ').some(t=>t&&(list[0].genre||'').split(' · ').includes(t))||x.publisher&&x.publisher===list[0].publisher))).slice(0,5).map(g=><button key={g.id} onClick={()=>this.setState({detailId:g.id})}><Art id={g.id} illustrated/><b>{g.name}</b></button>)}</div>}
        {!list.length && (
          <div className="panel empty">
            <Icon name="search" size={30} />
            <strong>No matching titles</strong>
            <span>Try changing your filters or loading Steam metadata.</span>
            <Button onClick={reset}>Reset filters</Button>
          </div>
        )}
        <div className="pagination-bar">
          <span className="small muted">
            {list.length ? page * s.pageSize + 1 + '–' + Math.min((page + 1) * s.pageSize, list.length) : '0'} of {list.length}
          </span>
          <label>
            Per page{' '}
            <select
              aria-label="Games per page"
              value={s.pageSize}
              onChange={(e) => this.setState({ pageSize: +e.target.value, pageIndex: 0, pageJump: '1' })}
            >
              {[12, 24, 48, 72, 96, 120, 240].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <Button disabled={page === 0} onClick={() => changePage(0)}>
            First
          </Button>
          <Button disabled={page === 0} onClick={() => changePage(page - 1)}>
            Previous
          </Button>
          <span className="small">
            Page {page + 1} of {maxPage}
          </span>
          <Button disabled={page >= maxPage - 1} onClick={() => changePage(page + 1)}>
            Next page
          </Button>
          <Button disabled={page >= maxPage - 1} onClick={() => changePage(maxPage - 1)}>
            Last
          </Button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              changePage((Math.floor(Number(s.pageJump)) || 1) - 1);
            }}
          >
            <label>
              Go to{' '}
              <input
                aria-label="Go to page"
                type="number"
                min="1"
                max={maxPage}
                value={s.pageJump}
                onChange={(e) => this.setState({ pageJump: e.target.value })}
              />
            </label>
            <button className="btn">Go</button>
          </form>
        </div>
        <p className="footnote">
          {live
            ? 'Compatibility is user-confirmed. Popular = Steam chart rank; trending = improved rank versus previous week. Chart coverage is not universal.'
            : 'Sample catalogue only.'}
        </p>
      </Fragment>
    );
  }

  randomBounds() {
    const s = this.state,
      min = Number((s.randomDraft || {}).min ?? s.randomMin),
      max = Number((s.randomDraft || {}).max ?? s.randomMax);
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max > 1440 || min > max) {
      this.toast('Enter a valid duration range (1–1440 minutes).');
      return null;
    }
    return { min, max };
  }
  randomConfig(enabled, reroll) {
    const b = this.randomBounds();
    if (!b) return;
    if (live) post('randomConfig', { ...b, enabled, reroll });
    else this.setState({ randomDurations: enabled, rerollDurations: reroll, randomMin: b.min, randomMax: b.max });
    this.setState({ randomDraft: null });
  }
  randomDurations(ids) {
    const b = this.randomBounds();
    if (!b) return;
    if (live) post('randomDurations', { ...b, ids });
    else
      this.setState((s) => ({
        queue: s.queue.map((x) =>
          !x.locked && (!ids.length || ids.includes(x.id))
            ? { ...x, minutes: b.min + Math.floor(Math.random() * (b.max - b.min + 1)) }
            : x,
        ),
      }));
  }
  rotation() {
    const s = this.state,
      active = rotationTime(s).current;
    const available = s.queue
      .slice(active + 1)
      .filter((x) => !x.locked && (!s.queueSearch || fuzzyScore(game(x.id), s.queueSearch)))
      .map((x) => x.id);
    return (
      <Fragment>
        {this.header(
          'Rotation',
          null,
          <div className="page-tools">
            <Button icon="mix" onClick={()=>this.setState({tool:'smart'})}>Smart rotation</Button>
            <Button icon="shuffle" onClick={() => this.setState({ mixOpen: true })}>
              Quick mix
            </Button>
            <Button icon="plus" kind="primary" onClick={() => this.go('Library')}>
              Add games
            </Button>
          </div>,
        )}
        <Ribbon app={this} />
        <div className="two-col rotation-layout">
          <section className="panel queue-editor">
            <div className="panel-heading">
              <h2>Rotation queue</h2>
              <span className="muted small">{s.queue.length} {s.queue.length===1?'title':'titles'}</span>
            </div>
            {(s.queue.length>1||s.rotation)&&<Budget app={this} game={game} />}
            {!!(s.running||s.rotation||s.queue.length||s.canUndo||s.canRedo)&&<div className="section-actions">
              {s.rotation||s.running ? (
                <Button icon="pulse" onClick={() => this.go('Overview')}>
                  View session
                </Button>
              ) : s.queue.length===1 ? (
                <Button icon="play" kind="primary" disabled={s.startPending || s.cleanupBlocked} onClick={()=>this.start(s.queue[0].id)}>Start solo</Button>
              ) : s.queue.length>1 && (
                <Button
                  icon="play"
                  kind="primary"
                  disabled={s.queue.length < 2 || (live && (s.running || s.startPending || s.cleanupBlocked))}
                  onClick={this.rotate}
                >
                  {live ? 'Start rotation' : 'Preview rotation'}
                </Button>
              )}
              {s.queue.length - active - 1 >= 2 && <Button
                icon="shuffle"
                onClick={() => (live ? post('shuffle') : this.setState((v) => ({ queue: v.queue.slice().reverse() })))}
              >
                Shuffle upcoming
              </Button>}
              <button className="icon-btn" aria-label="Undo" title="Undo" disabled={!s.canUndo} onClick={() => post('undo')}><Icon name="undo" size={17}/></button>
              <button className="icon-btn" aria-label="Redo" title="Redo" disabled={!s.canRedo} onClick={() => post('redo')}><Icon name="redo" size={17}/></button>
              {s.queue.length>1 && <button
                className="icon-btn"
                title="Clear queue"
                aria-label="Clear queue"
                disabled={!s.queue.length}
                onClick={() => this.setState({ confirmClear: true })}
              >
                <Icon name="trash" />
              </button>}
            </div>}
            {s.confirmClear && (
              <div role="alert" className="profile-confirm">
                <p>{s.rotation ? 'Remove all other games and finish after this one?' : 'Remove all games from the queue?'}</p>
                <div className="profile-actions">
                  <Button
                    kind="danger"
                    onClick={() => {
                      if (live) post('clear', { revision: s.queueRevision });
                      this.setState({ confirmClear: false, ...(!live ? { queue: [] } : {}) });
                    }}
                  >
                    Confirm clear
                  </Button>
                  <Button onClick={() => this.setState({ confirmClear: false })}>Cancel</Button>
                </div>
              </div>
            )}
            {s.queue.length === 1 && !s.running && !s.rotation && (
              <p className="section-copy">Solo play has no time limit. Add a second game to use rotation times.</p>
            )}
            {s.queue.length>1 && <div className="discover-tools">
              <input
                aria-label="Search queue"
                placeholder="Search queue"
                value={this.state.queueSearch}
                onChange={(e) => this.setState({ queueSearch: e.target.value })}
              />
              <Button disabled={!available.length} onClick={() => this.setState({ queueSelected: available })}>
                {s.queueSearch ? 'Select matches' : 'Select all'}
              </Button>
              {!!s.queueSelected.length && <Button onClick={() => this.setState({ queueSelected: [] })}>Deselect</Button>}
            </div>}
            {s.queue.length>1 && !!s.queueSelected.length && (
              <div className="discover-tools">
                <label>
                  Minutes{' '}
                  <input
                    aria-label="Bulk minutes"
                    type="number"
                    min="1"
                    max="1440"
                    value={this.state.bulkMinutes}
                    onChange={(e) => this.setState({ bulkMinutes: e.target.value })}
                  />
                </label>
                <Button
                  disabled={!Number.isInteger(+s.bulkMinutes) || +s.bulkMinutes < 1 || +s.bulkMinutes > 1440}
                  onClick={() => {
                    let ids = this.state.queueSelected,
                      minutes = Math.max(1, Math.min(1440, Math.floor(Number(this.state.bulkMinutes) || 1)));
                    if (live) post('bulkDuration', { ids, minutes });
                    else this.setState((v) => ({ queue: v.queue.map((x) => (ids.includes(x.id) ? { ...x, minutes } : x)) }));
                    this.setState({ queueSelected: [] });
                  }}
                >
                  Set duration ({this.state.queueSelected.length})
                </Button>
              </div>
            )}
            {this.queueRows(true)}
          </section>
          <RotationSide
            savedCount={s.profiles.length}
            order={this.state.rotationOrder}
            onOrder={this.setRotationOrder}
            panels={{
              preferences: <Timing app={this} />,
              random: <RandomTimes app={this} />,
              profiles: (
                <SavedQueues state={this.state} onChange={(value) => this.setState(value)} onAction={this.profileAction} />
              ),
              help: (
                <details className="queue-help"><summary><Icon name="info" size={16} />Queue guidance<Icon name="down" size={15}/></summary>
                  <p>Default time applies to games without a custom duration. Randomize now changes only selected games, or all eligible games if none are selected. Locked and playing games keep their time.</p>
                  <p>Each cycle randomizes when playback starts and on every repeat. Edits preserve the active timer. Clearing keeps the current game. Stop playback before loading a saved queue.</p>
                </details>
              ),
            }}
          />
        </div>
      </Fragment>
    );
  }
  history() {
    return <History app={this} />;
  }
  settings() {
    const matches = (...values) =>
      values
        .join(' ')
        .toLowerCase()
        .includes((this.state.preferencesQuery || '').trim().toLowerCase());
    let groups = [
      [
        'Application',
        [
          ['tray', 'Minimize to system tray', 'Keep the workspace available in the notification area.'],
          ...(!live ? [['history', 'Keep local history', 'Store session records locally.']] : []),
        ],
      ],
      [
        'Monitoring',
        [
          ['discord', 'Discord monitoring', 'Monitor whether the desktop client is running.'],
          ['real', 'Real-game monitoring', 'Observe genuine game sessions.'],
          ['recovery', 'Automatic recovery', 'Handle unexpected worker termination.'],
        ],
      ],
      ...(!live ? [['Data & appearance', [['art', 'Cache artwork', 'Keep artwork available offline.']]]] : []),
    ];
    return (
      <Fragment>
        {this.header(
          'Settings',
          'Activity ' + (this.state.appVersion || 'preview') + '  ·  Developed by BLACK CAT',
          <div className="search-box preference-search">
            <Icon name="search" />
            <input
              type="search"
              aria-label="Search settings"
              placeholder="Search settings"
              value={this.state.preferencesQuery || ''}
              onChange={(e) => this.setState({ preferencesQuery: e.target.value })}
            />
          </div>,
        )}
        <div className="settings-grid">
          {groups
            .filter(([title, rows]) => matches(title, rows.flat().join(' ')))
            .map(([title, rows]) => (
              <section className="panel" key={title}>
                <h2>{title}</h2>
                {rows.map(([key, label, desc]) => (
                  <div className="setting-row" key={key}>
                    <div>
                      <strong>{label}</strong>
                      <span>{desc}</span>
                    </div>
                    <button
                      role="switch"
                      aria-label={label}
                      aria-checked={this.state.settings[key]}
                      className={'switch ' + (this.state.settings[key] ? 'on' : '')}
                      onClick={() => this.toggle(key)}
                    />
                  </div>
                ))}
              </section>
            ))}
          {live && matches('Real-game diagnostics monitoring check scan now') && (
            <section className="panel">
              <h2>Real-game diagnostics</h2>
              <p className="section-copy">
                {this.state.monitorKnown ? this.state.realGame || 'No confirmed game detected' : 'Monitoring status unknown'}
              </p>
              <p className="section-copy">
                {this.state.monitorDetail || 'Waiting for scan'} · {this.state.lastMonitor || '—'}
              </p>
              {this.state.realGamePid > 0 && (
                <p className="section-copy monitor-path">
                  PID {this.state.realGamePid} · {this.state.realGamePath}
                </p>
              )}
              <Button icon="refresh" onClick={() => post('scan')}>
                Scan now
              </Button>
            </section>
          )}
          {live &&
            !window.activityDemo &&
            matches('Software updates check for updates release channel stable development beta') && (
              <section className="panel">
                <h2>Software updates</h2>
                <p className="section-copy">
                  Running Activity {this.state.appVersion}. Check the private repository for an approved release.
                </p>
                <div className="discover-tools">
                  <label>
                    Release channel{' '}
                    <select
                      aria-label="Release channel"
                      value={this.state.updateChannel || 'stable'}
                      disabled={this.state.updateStatus === 'checking'}
                      onChange={(e) => {
                        const updateChannel = e.target.value;
                        this.setState({ updateChannel, updateStatus: '', updateMessage: '' });
                        try {
                          localStorage.setItem('activity-update-channel', JSON.stringify(updateChannel));
                        } catch {
                          this.toast('Channel changed for this session. Could not save the preference.');
                        }
                      }}
                    >
                      <option value="stable">Stable</option>
                      <option value="beta">Beta</option>
                      <option value="development">Development</option>
                    </select>
                  </label>
                  <Button
                    data-check-updates
                    icon="refresh"
                    disabled={!this.state.updateChannel || this.state.updateStatus === 'checking'}
                    onClick={() => {
                      this.setState({
                        updateStatus: 'checking',
                        updateMessage: 'Checking the ' + this.state.updateChannel + ' channel…',
                      });
                      post('checkUpdates', { channel: this.state.updateChannel });
                    }}
                  >
                    {this.state.updateStatus === 'checking' ? 'Checking…' : 'Check for updates'}
                  </Button>
                  {this.state.updateStatus === 'available' && (
                    <Button
                      data-review-update
                      kind="primary"
                      onClick={() => {
                        this.setState({ updateStatus: 'opening', updateMessage: 'Opening updater…' });
                        post('reviewUpdate', { channel: this.state.updateChannel });
                      }}
                    >
                      Review update
                    </Button>
                  )}
                </div>
                <div role="status" aria-live="polite" data-update-status={this.state.updateStatus}>
                  {this.state.updateMessage && <p className="section-copy">{this.state.updateMessage}</p>}
                </div>
                <p className="footnote">
                  {this.state.updateStatus === 'available'
                    ? 'Building requires Node.js with npm and the .NET 10 SDK. You’ll confirm the build and installation separately.'
                    : 'Requires Git for Windows with access to the private repository. Checking leaves your session running.'}
                </p>
              </section>
            )}
          {matches('Appearance home theme artwork font color accent text size spacing window frame compact navigation') && (
            <section className="panel">
              <h2>Appearance</h2>
              <p className="section-copy">Change the theme, color, text size and spacing.</p>
              <Button icon="palette" onClick={() => this.setState({ appearance: true })}>
                Customize appearance
              </Button>
              <p className="footnote">
                {live && !window.activityDemo
                  ? 'Settings are saved locally. Artwork is cached automatically.'
                  : 'Settings are saved for the design preview only.'}
              </p>
              <div className="setting-row">
                <div>
                  <strong>Compact navigation</strong>
                  <span>Use icons for all pages.</span>
                </div>
                <button
                  role="switch"
                  aria-label="Compact navigation"
                  aria-checked={!!this.state.sidebarMini}
                  className={'switch ' + (this.state.sidebarMini ? 'on' : '')}
                  onClick={this.toggleSidebar}
                />
              </div>
            </section>
          )}
          {matches('Library collections backup restore export health artwork data')&&<ActivityData app={this}/>}
          {this.state.checkpoint&&!this.state.running&&<section className="panel"><h2>Interrupted session</h2><Button onClick={()=>this.setState({tool:'recovery'})}>Review session</Button></section>}
          <div className="settings-empty">No matching settings. Try “theme” or “updates”.</div>
        </div>
      </Fragment>
    );
  }
  render() {
    const s = this.state,
      t = s.theme,
      dark =
        t.mode === 'Dark' ||
        t.mode === 'OLED' ||
        (t.mode === 'System' && window.matchMedia('(prefers-color-scheme:dark)').matches);
    const vars = themeVars(t, dark);
    if (t.font==='Arial'||t.font==='Georgia') vars['--display']=vars['--font'];
    const atHome = s.page === 'Overview' && !s.board,
      theater = atHome && s.theater;
    return (
      <div
        data-density={t.density}
        data-screen={atHome ? (theater ? 'home' : s.studio ? 'studio' : 'play') : s.page}
        data-compact={s.sidebarMini || undefined}
        data-mini={s.mini || undefined}
        className={'shell ' + (dark ? 'dark ' : 'light ') + (t.motion ? '' : 'no-motion')}
        style={vars}
      >
        <Mast app={this} nav={nav} draft={noteChanged(s.noteDraft, s.notes)} />
        {s.mini && <MiniPlayer app={this} />}
        <div className="workspace" inert={!!s.mini}>
          <div className="stage">
            {(s.saveError || s.cleanupBlocked) && (
              <div className="attention" role="alert">
                {s.saveError || 'Worker cleanup is pending.'}
                {s.cleanupBlocked && <Button onClick={() => post('stop')}>Retry stop</Button>}
              </div>
            )}
            <main
              key={s.page + (s.board ? '-board' : theater ? '-theater' : s.studio ? '-studio' : '')}
              data-page={s.page}
              className="main"
              onScroll={(e) => e.currentTarget.closest('.shell').classList.toggle('passed', e.currentTarget.scrollTop > 22)}
            >
              {s.page === 'Overview' ? (
                s.board ? (
                  this.overview()
                ) : theater ? (
                  <Home app={this} />
                ) : s.studio ? (
                  <Studio app={this} />
                ) : (
                  <PlayRoom app={this} />
                )
              ) : s.page === 'Library' ? (
                this.library()
              ) : s.page === 'Favorites' ? (
                this.library(true)
              ) : s.page === 'Rotation' ? (
                this.rotation()
              ) : s.page === 'History' ? (
                this.history()
              ) : s.page === 'Resources' ? (
                <FullResources
                  sample={s.resourceSample}
                  history={s.resourceHistory}
                  live={live}
                  seconds={s.resourceSeconds}
                  extended={s.extendedSensors}
                  onExtended={(value) =>
                    live ? post('extendedSensors', { value }) : this.setState({ extendedSensors: value })
                  }
                  onInterval={(seconds) =>
                    live ? post('resourceInterval', { seconds }) : this.setState({ resourceSeconds: seconds })
                  }
                />
              ) : s.page === 'Notes' ? (
                <NotesPage game={game} state={s} onChange={(value) => this.setState(value)} onAction={this.noteAction} />
              ) : (
                this.settings()
              )}
            </main>
            {['Library', 'Favorites'].includes(s.page) && <QueueTray app={this} />}
            <SessionBar app={this} game={game} />
          </div>
        </div>
        {s.detailId && byId.has(s.detailId) && <Detail app={this} g={game(s.detailId)} />}
        {s.coverId && byId.has(s.coverId) && (
          <CoverEditor key={s.coverId} app={this} game={game(s.coverId)} close={() => this.setState({ coverId: null })} />
        )}
        {s.tool&&<Tools app={this}/>}
        {s.mixOpen && <QuickMix app={this} />}
        {s.appearance && <Appearance app={this} defaults={defaults} previousLook={previousLook} previewLook={previewLook}/>}
        {s.toast && (
          <div className="toast" role="status">
            <Icon name="info" />
            {s.toast}
            {s.toast==='Session saved'&&s.recap&&<button className="text-button" onClick={()=>this.setState({tool:'recap',toast:''})}>Recap</button>}
            <button className="icon-btn" onClick={() => this.setState({ toast: '' })} aria-label="Dismiss">
              <Icon name="close" size={15} />
            </button>
          </div>
        )}
      </div>
    );
  }
}
if (ReactDOM.createRoot) ReactDOM.createRoot(document.getElementById('root')).render(<App />);
else ReactDOM.render(<App />, document.getElementById('root'));
