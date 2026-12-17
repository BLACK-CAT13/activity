import React, { useEffect, useRef, useState } from 'react';
import { Art, Button, Icon, artCache, artListeners } from './elements';
import { IllustratedCover } from './covers';
import { useCover, loadCovers, saveCover, LocalCover } from './cover-store';
import { Sheet } from './desk';

const names = [
  'Golden tree',
  'Neon city',
  'Blue forest',
  'Dragon',
  'Underworld',
  'Sunset',
  'Racing',
  'Explorer',
  'Farm',
  'Lava',
  'Robot',
  'Noir',
  'Red skyline',
  'Martial arts',
  'Wildlands',
  'Cat',
  'Winter',
  'Castle',
  'Spirit',
  'Fox',
  'Mountain',
  'Dunes',
  'Hiker',
  'Clockwork',
  'Moon',
  'Wasteland',
  'Shadows',
  'Other worlds',
  'Ninja',
  'Samurai',
  'Pixel forest',
  'City',
];
const limit = (v) => Math.round(Math.max(0, Math.min(100, v)));

export function CoverEditor({ game, app, close }) {
  const [loaded, setLoaded] = useState(false),
    [failed, setFailed] = useState(false);
  const saved = useCover(game.id);
  useEffect(() => {
    let live = true;
    loadCovers().then(
      () => live && setLoaded(true),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);
  if (!loaded)
    return (
      <Sheet title="Edit cover" close={close}>
        <p role="status">
          {failed ? 'Local storage is unavailable. Close and reopen Activity before editing covers.' : 'Opening covers…'}
        </p>
      </Sheet>
    );
  return <Chooser app={app} game={game} saved={saved} close={close} />;
}
function Chooser({ app, game, saved, close }) {
  const [choice, choose] = useState(saved || null);
  const [file, setFile] = useState(null),
    [url, setUrl] = useState(null),
    [error, warn] = useState(''),
    [busy, setBusy] = useState(false);
  const [over, highlight] = useState(false),
    [original, setOriginal] = useState(artCache[game.id]);
  const input = useRef(null),
    pan = useRef(null),
    draft = useRef(saved?.kind === 'file' ? saved : null);
  const mine = choice?.kind === 'file';
  const illustrated = app.state.theme.playerCovers !== 'Originals';
  const fallback = choice?.kind === 'original' || (!choice && !illustrated);
  useEffect(() => {
    const listener = (id, url) => {
      if (id === game.id) setOriginal(url);
    };
    artListeners.add(listener);
    listener(game.id, artCache[game.id]);
    return () => artListeners.delete(listener);
  }, [game.id]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  const pick = (value) => {
    warn('');
    choose(value);
    if (value?.kind === 'file') draft.current = value;
  };
  function move(e) {
    if (!pan.current || e.pointerId !== pan.current.id) return;
    const p = pan.current;
    const x = p.dx > 0 ? limit(p.x + ((p.left - e.clientX) * 100) / p.dx) : p.x;
    const y = p.dy > 0 ? limit(p.y + ((p.top - e.clientY) * 100) / p.dy) : p.y;
    pick({ ...choice, x, y });
  }
  async function load(file) {
    if (!file || busy) return;
    warn('');
    if (!['image/webp', 'image/jpeg', 'image/png'].includes(file.type) || file.size > 12 * 1024 * 1024) {
      warn('Choose a PNG, JPEG or WebP up to 12 MB.');
      return;
    }
    setBusy(true);
    let tmp;
    try {
      // Decode the file as a raster. No paths or image data go to the host.
      const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      const head = String.fromCharCode(...bytes);
      if (
        !(
          head.startsWith('\x89PNG\r\n\x1a\n') ||
          head.startsWith('\xff\xd8\xff') ||
          (head.startsWith('RIFF') && head.endsWith('WEBP'))
        )
      )
        throw Error();
      tmp = URL.createObjectURL(file);
      const image = new Image();
      image.src = tmp;
      await image.decode();
      const w = image.naturalWidth,
        h = image.naturalHeight;
      if (!w || !h || w * h > 32000000) {
        warn('Choose an image up to 32 megapixels.');
        return;
      }
      setFile(file);
      setUrl(tmp);
      tmp = null;
      pick({ kind: 'file', x: 50, y: 50, wide: w / h > 0.76 });
    } catch {
      warn('Could not read this image. Try a different file.');
    } finally {
      if (tmp) URL.revokeObjectURL(tmp);
      setBusy(false);
    }
  }
  async function save() {
    if (busy) return;
    setBusy(true);
    try {
      await saveCover(game.id, choice, file);
      close();
      app.toast(choice ? 'Cover saved for ' + game.name : 'Default cover restored');
    } catch {
      setBusy(false);
      warn('Could not save the cover. Check available storage and try again.');
    }
  }
  // Prevent the standalone HTML from navigating to a dropped file if it
  // lands on the dialog's frame or backdrop.
  useEffect(() => {
    const stay = (e) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    window.addEventListener('dragover', stay);
    window.addEventListener('drop', stay);
    return () => {
      window.removeEventListener('dragover', stay);
      window.removeEventListener('drop', stay);
    };
  }, []);
  const axis = choice?.wide ? 'x' : 'y';
  const description = mine
    ? 'Drag to reposition'
    : choice?.kind === 'illustration'
      ? names[choice.index]
      : fallback
        ? original === undefined
          ? 'Checking artwork…'
          : original
            ? 'Original artwork'
            : 'No original available · Using illustration'
        : 'Automatic illustration';
  return (
    <Sheet
      title="Edit cover"
      close={(e) => {
        if (!busy) close();
        else e?.preventDefault();
      }}
    >
      <div
        className="cover-composer"
        data-over={over || undefined}
        onDragOver={(e) => {
          e.preventDefault();
          if (e.dataTransfer.types.includes('Files')) {
            highlight(true);
            e.dataTransfer.dropEffect = 'copy';
          }
        }}
        onDragLeave={(e) => {
          if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) highlight(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          highlight(false);
          load(e.dataTransfer.files[0]);
        }}
      >
        <div className="cover-sample">
          <div
            className="cover-frame"
            data-movable={mine || undefined}
            onPointerDown={(e) => {
              if (!mine || busy || e.button !== 0) return;
              const frame = e.currentTarget,
                img = frame.querySelector('img');
              if (!img?.naturalWidth) return;
              const scale = Math.max(frame.clientWidth / img.naturalWidth, frame.clientHeight / img.naturalHeight);
              pan.current = {
                id: e.pointerId,
                x: choice.x,
                y: choice.y,
                left: e.clientX,
                top: e.clientY,
                dx: Math.max(0, img.naturalWidth * scale - frame.clientWidth),
                dy: Math.max(0, img.naturalHeight * scale - frame.clientHeight),
              };
              frame.setPointerCapture(e.pointerId);
            }}
            onPointerMove={move}
            onLostPointerCapture={() => (pan.current = null)}
          >
            {mine ? (
              url ? (
                <img
                  className="art"
                  alt=""
                  src={url}
                  draggable={false}
                  style={{ objectPosition: choice.x + '% ' + choice.y + '%' }}
                />
              ) : (
                <div className="local-framing" style={{ '--focal': choice.x + '% ' + choice.y + '%' }}>
                  <LocalCover choice={saved} onFailure={() => warn('The saved cover is missing. Select a replacement.')} />
                </div>
              )
            ) : fallback ? (
              <Art raw id={game.id} poster />
            ) : (
              <IllustratedCover id={game.id} index={choice?.index} />
            )}
          </div>
          <strong title={game.name}>{game.name}</strong>
          <small>{description}</small>
          {mine && (
            <div className="cover-focus">
              <input
                type="range"
                aria-label="Cover position"
                min={0}
                max={100}
                value={choice[axis]}
                onChange={(e) => pick({ ...choice, [axis]: +e.target.value })}
              />
              <button onClick={() => pick({ ...choice, x: 50, y: 50 })}>Center</button>
            </div>
          )}
        </div>
        <div className="cover-choices">
          <div className="cover-sources">
            <button aria-pressed={!choice} onClick={() => pick(null)}>
              Default
            </button>
            <button aria-pressed={choice?.kind === 'original'} onClick={() => pick({ kind: 'original' })}>
              Original
            </button>
            <button aria-pressed={mine} onClick={() => (draft.current && !mine ? pick(draft.current) : input.current.click())}>
              <Icon name="picture" size={15} />
              {mine ? 'Replace' : 'My image'}
            </button>
          </div>
          <input
            ref={input}
            hidden
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Choose local image"
            onChange={(e) => {
              load(e.target.files[0]);
              e.target.value = '';
            }}
          />
          <div className="choice-title">
            <b>Illustrations</b>
            <small>32</small>
          </div>
          <div className="cover-options">
            {names.map((name, i) => (
              <button
                type="button"
                key={i}
                title={name}
                aria-label={'Use ' + name}
                aria-pressed={choice?.index === i}
                onClick={() => pick({ kind: 'illustration', index: i })}
              >
                <IllustratedCover index={i} />
                {choice?.index === i && <Icon name="check" size={15} />}
              </button>
            ))}
          </div>
          <p>
            Drop a PNG, JPEG or WebP here, up to 12 MB.{' '}
            {window.activityDemo ? 'Saved in this browser only.' : 'Saved on this device only.'}
          </p>
        </div>
      </div>
      {error && (
        <p role="alert" className="plan-error">
          {error}
        </p>
      )}
      <footer>
        <Button disabled={busy} onClick={close}>
          Cancel
        </Button>
        <Button icon="check" kind="primary" disabled={busy || !!error} onClick={save}>
          {busy ? 'Working…' : 'Save cover'}
        </Button>
      </footer>
    </Sheet>
  );
}
