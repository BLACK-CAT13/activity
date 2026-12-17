import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { coverKey } from './covers';

// Only read light metadata at launch. The two stores commit together, so a
// failed write can't lose the previous image or orphan the replacement.
const entries = new Map();
const listeners = new Set();
function notify() {
  for (const cb of listeners) cb();
}
function subscribe(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
export function useCover(id) {
  const key = coverKey(id);
  return useSyncExternalStore(subscribe, () => entries.get(key));
}
let ready;
function connect() {
  if (ready) return ready;
  ready = new Promise((resolve, reject) => {
    const request = indexedDB.open('activity-artwork', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('choices', { keyPath: 'key' });
      request.result.createObjectStore('images');
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Close other Activity windows and try again.'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        ready = null;
      };
      const read = db.transaction('choices').objectStore('choices').getAll();
      read.onsuccess = () => {
        entries.clear();
        for (const item of read.result) entries.set(item.key, item);
        notify();
        resolve(db);
      };
      read.onerror = () => {
        db.close();
        reject(read.error);
      };
    };
  }).catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}
export const loadCovers = () => connect();
export async function saveCover(id, choice, file) {
  const key = coverKey(id),
    db = await connect();
  const item = choice && { ...choice, key };
  if (item?.kind === 'file' && !file && entries.get(key)?.kind !== 'file') throw new Error('Choose a file first.');
  await new Promise((resolve, reject) => {
    const tx = db.transaction(['choices', 'images'], 'readwrite');
    tx.onabort = () => reject(tx.error || new Error('No changes were made.'));
    tx.oncomplete = resolve;
    const choices = tx.objectStore('choices'),
      images = tx.objectStore('images');
    if (item) choices.put(item);
    else choices.delete(key);
    if (item?.kind !== 'file') images.delete(key);
    // Save the content only, without a filename or path.
    else if (file) images.put(file.slice(0, file.size, file.type), key);
  });
  if (item) entries.set(key, item);
  else entries.delete(key);
  notify();
}

// A game's foreground, reflection and backdrop can share one object URL.
// Release it when the last visible use goes away, including on rapid jumps.
const active = new Map();
function retain(choice) {
  let ref = active.get(choice);
  if (!ref) {
    ref = { count: 0, url: null };
    ref.pending = connect().then(
      (db) =>
        new Promise((resolve, reject) => {
          const get = db.transaction('images').objectStore('images').get(choice.key);
          get.onerror = () => reject(get.error);
          get.onsuccess = () => {
            if (!ref.count) return resolve(null);
            if (!(get.result instanceof Blob)) return reject(new Error('Missing image'));
            ref.url = URL.createObjectURL(get.result);
            resolve(ref.url);
          };
        }),
    );
    active.set(choice, ref);
  }
  ref.count++;
  return ref;
}
export function LocalCover({ choice, className = '', onFailure }) {
  const [image, setImage] = useState(null);
  const src = image?.choice === choice ? image.url : null;
  const failed = src === false;
  useEffect(() => {
    let mounted = true;
    const ref = retain(choice);
    ref.pending.then(
      (url) => {
        if (mounted) setImage({ choice, url });
      },
      () => {
        if (mounted) setImage({ choice, url: false });
      },
    );
    return () => {
      mounted = false;
      if (--ref.count === 0) {
        active.delete(choice);
        if (ref.url) URL.revokeObjectURL(ref.url);
      }
    };
  }, [choice]);
  useEffect(() => {
    if (failed) onFailure?.();
  }, [failed, onFailure]);
  if (!src)
    return (
      <div
        className={'art local-cover-state ' + className}
        role={failed ? 'img' : undefined}
        aria-label={failed ? 'Missing local cover' : undefined}
      >
        {failed ? 'Missing image' : ''}
      </div>
    );
  return (
    <img
      src={src}
      loading="lazy"
      className={'art personal-cover ' + className}
      draggable={false}
      alt=""
      onError={() => setImage({ choice, url: false })}
      style={{ objectFit: 'cover', objectPosition: choice.x + '% ' + choice.y + '%' }}
    />
  );
}
