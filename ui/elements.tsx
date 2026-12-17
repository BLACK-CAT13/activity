import { Sleeve, IllustratedCover } from './covers';
import { useCover, LocalCover } from './cover-store';
import React from 'react';
const R = React;
const paths = {
  picture: 'M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2zM3 17l5-5 4 4 4-5 5 6M14 8h.01',
  studio: 'M3 4h18v16H3zM15 4v16M3 12h12',
  cinema: 'M2 5h20v14H2zM10 9l5 3-5 3z',
  mini: 'M21 10V4H3v15h6m3-6h10v7H12z',
  redo: 'M15 4l6 6-6 6M21 10H10a6 6 0 0 0-6 6v2',
  unlock: 'M6 10h12v10H6zM8 10V7a4 4 0 0 1 7.9-1',
  queue: 'M3 5h18M3 12h10M3 19h10M17 10l5 5-5 5z',
  focus: 'M3 9V4h5M16 4h5v5M3 15v5h5M21 15v5h-5',
  exit: 'M8 3v5H3M21 8h-5V3M3 16h5v5M16 21v-5h5',
  lock: 'M6 10h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1M8 10V7a4 4 0 0 1 8 0v3M12 14v2',
  rewind: 'M19 5 8 12l11 7zM5 5v14',
  waveform: 'M3 9v6m4-9v12m5-15v18m5-14v10m4-8v6',
  mix: 'M2 7h7l3 5-3 5H2M15 7h6m-3-3 3 3-3 3M15 17h6m-3-3 3 3-3 3M9 7l6 10M9 17l6-10',
  undo: 'M9 4 3 10l6 6M3 10h11a6 6 0 0 1 6 6v3',
  left: 'M15 5l-7 7 7 7',

  pulse: 'M2 12h5l3-8 4 16 3-8h5',
  bookmark: 'M6 3h12v18l-6-4-6 4Z',
  chart: 'M4 4v16h16M8 15v-4m5 4V6m5 9V9',
  calendar: 'M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16',
  up: 'm6 15 6-6 6 6',
  panel: 'M3 4h18v16H3z M9 4v16',
  layout: 'M3 3h7v10H3zM3 17h7v4H3zM14 3h7v5h-7zM14 12h7v9h-7z',
  pin: 'M8 3h8m-7 0v7l-4 5h14l-4-5V3M12 15v6',
  shuffle: 'M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-4m4-5c1-2 2-3 4-3h3m-3-3 3 3-3 3',
  copy: 'M8 8h12v13H8zM16 5V3H4v13h1',
  notes: 'M5 3h14v18H5z M8 7h8 M8 11h8 M8 15h5',
  home: 'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-8H9v8H4a1 1 0 0 1-1-1z',
  library: 'M4 5h5v15H4z M12 5h3v15h-3z M18 5l4 14-3 1-4-14',
  repeat: 'M17 2l4 4-4 4 M3 11V9a3 3 0 0 1 3-3h15 M7 22l-4-4 4-4 M21 13v2a3 3 0 0 1-3 3H3',
  history: 'M3 12a9 9 0 1 0 3-7 M3 4v5h5 M12 7v5l4 2',
  heart: 'M20.8 8.5c0 4.2-8.8 10-8.8 10s-8.8-5.8-8.8-10a4.7 4.7 0 0 1 8.8-2.4 4.7 4.7 0 0 1 8.8 2.4Z',
  settings:
    'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7 M10 3h4l.7 2.4 2 .9 2.3-1.1 2 3.5-1.7 1.7v2.3l1.7 1.7-2 3.5-2.3-1.1-2 .9L14 21h-4l-.7-2.4-2-.9L5 18.8l-2-3.5 1.7-1.7v-2.3L3 9.6l2-3.5 2.3 1.1 2-.9z',
  palette:
    'M12 3a9 9 0 1 0 0 18h1.5a2 2 0 0 0 1.4-3.4 1.5 1.5 0 0 1 1.1-2.6h2A3 3 0 0 0 21 12a9 9 0 0 0-9-9Z M7 10h.01 M10 6h.01 M15 7h.01 M17 11h.01',
  search: 'M15.5 15.5 21 21 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
  plus: 'M12 5v14 M5 12h14',
  pause: 'M8 5v14 M16 5v14',
  play: 'm8 5 12 7-12 7z',
  next: 'm5 5 10 7-10 7z M19 5v14',
  stop: 'M6 6h12v12H6z',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  arrow: 'M5 12h14 M13 6l6 6-6 6',
  down: 'm6 9 6 6 6-6',
  grip: 'M9 5h.01 M15 5h.01 M9 12h.01 M15 12h.01 M9 19h.01 M15 19h.01',
  check: 'm5 12 4 4L19 6',
  close: 'm6 6 12 12 M18 6 6 18',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5 19 19 M5 19l1.5-1.5 M17.5 6.5 19 5',
  moon: 'M20 15A9 9 0 0 1 9 4 9 9 0 1 0 20 15Z',
  monitor: 'M3 4h18v13H3z M8 21h8 M12 17v4',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  list: 'M8 5h13 M8 12h13 M8 19h13 M3 5h.01 M3 12h.01 M3 19h.01',
  game: 'M7 6h10c3 0 4 4 4 8s-2 5-4 3l-3-3h-4l-3 3c-2 2-4 1-4-3s1-8 4-8Z M6 10h4 M8 8v4 M16 10h.01 M19 12h.01',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2',
  chip: 'M6 6h12v12H6z M9 9h6v6H9z M9 3v3 M15 3v3 M9 18v3 M15 18v3 M3 9h3 M3 15h3 M18 9h3 M18 15h3',
  disk: 'M3 7a9 4 0 1 0 18 0 9 4 0 1 0-18 0 M3 7v10a9 4 0 0 0 18 0V7 M3 12a9 4 0 0 0 18 0',
  shield: 'M12 3l8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6z m-4 9 3 3 5-6',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 11v5 M12 7h.01',
  bell: 'M18 8a6 6 0 0 0-12 0v5l-2 3h16l-2-3z M10 20h4',
  trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 10v7 M14 10v7',
  refresh: 'M20 7v5h-5 M20 12a8 8 0 1 0-2 5',
  external: 'M13 5h6v6 M19 5l-9 9 M19 13v6H5V5h6',
  layers: 'm12 3 9 5-9 5-9-5z m-9 9 9 5 9-5 m-18 4 9 5 9-5',
  sliders: 'M4 7h16 M4 17h16 M8 4v6 M16 14v6',
  minus: 'M5 12h14',
  square: 'M5 5h14v14H5z',
  chevron: 'm9 6 6 6-6 6',
};
function Icon({ name, size = 18, ...rest }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      <path d={paths[name] || paths.game} />
    </svg>
  );
}
const live = !!(window.chrome && window.chrome.webview);
const post = (op, data = {}) => {
  if (live) window.chrome.webview.postMessage({ op, ...data });
};
const artCache = {};
const artPending = new Set();
const artListeners = new Set();
function Art({ raw = false, illustrated = false, ...props }) {
  const saved = useCover(props.id);
  const choice = raw ? null : saved;
  if (choice?.kind === 'file') return <LocalCover choice={choice} className={props.className} />;
  if (choice?.kind === 'illustration' || (!choice && illustrated))
    return <IllustratedCover id={props.id} index={choice?.index} className={props.className} />;
  return <CachedArt key={props.id} {...props} />;
}
class CachedArt extends R.PureComponent {
  constructor(p) {
    super(p);
    this.state = { url: artCache[p.id] || '' };
  }
  componentDidMount() {
    this.listener = (id, url) => {
      if (id === this.props.id) this.setState({ url });
    };
    artListeners.add(this.listener);
    this.observe();
  }
  componentDidUpdate(old) {
    if (old.id !== this.props.id) {
      this.setState({ url: artCache[this.props.id] || '' });
      this.observe();
    }
  }
  componentWillUnmount() {
    artListeners.delete(this.listener);
    if (this.observer) this.observer.disconnect();
  }
  observe() {
    if (this.observer) this.observer.disconnect();
    if (!live) return;
    if (!window.IntersectionObserver || !this.el) {
      this.request();
      return;
    }
    this.observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          this.request();
          this.observer.disconnect();
        }
      },
      { rootMargin: '160px' },
    );
    this.observer.observe(this.el);
  }
  request() {
    if (live && !artPending.has(this.props.id) && !Object.prototype.hasOwnProperty.call(artCache, this.props.id)) {
      artPending.add(this.props.id);
      post('art', { id: this.props.id });
    }
  }
  render() {
    let { id, className = '', poster = false, ...rest } = this.props;
    const src = this.state.url;
    let code = 29;
    for (const char of String(id)) code = (code * 31 + char.charCodeAt(0)) >>> 0;
    code = Math.imul(code ^ (code >>> 16), 0x45d9f3b) >>> 0;
    const hue = code % 360;
    const image = src && (
      <img
        ref={(el) => (this.el = el)}
        loading="lazy"
        className={'art ' + className}
        src={src}
        onLoad={(e) => {
          const img = e.currentTarget;
          img.classList.toggle('square-cover', img.naturalWidth / img.naturalHeight < 1.35);
        }}
        onError={() => {
          artCache[id] = '';
          for (const listener of artListeners) listener(id, '');
        }}
        alt=""
        draggable={false}
        {...rest}
      />
    );
    if (src) {
      // Preserve the full logo and focal point. Fill letterboxing with a
      // defocused copy of the same cached resource.
      return poster ? (
        <div className="art fitted-poster" aria-hidden="true">
          <img className="poster-backfill" alt="" src={src} draggable={false} />
          {image}
        </div>
      ) : (
        image
      );
    }
    return (
      <div
        ref={(el) => (this.el = el)}
        className={'art placeholder ' + className}
        aria-hidden="true"
        style={{ '--art-hue': hue }}
      >
        <Sleeve id={id} seed={code} />
      </div>
    );
  }
}
function Button({ icon, children, kind = '', className = '', ...p }) {
  return (
    <button className={'btn ' + kind + ' ' + className} {...p}>
      {icon && <Icon name={icon} size={16} />} {children}
    </button>
  );
}

module.exports = { Art, Button, Icon, post, live, artCache, artPending, artListeners };
