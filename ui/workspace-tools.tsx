const {I,Modal}=require('./prototype.tsx');
const {hasPrototypeArt}=require('./covers.tsx');
const {Heading,Drawer}=require('./tools-parity.tsx');
const R = window.React;
const { Icon, Art } = require('./elements.tsx');
const { noteChanged, clock } = require('./studio-model.js');
const { useState, useRef } = R;
const { validName, matchingName, duration, filterNotes, emptyNote } = require('./workspace-model.js');
function SavedQueues({ state, onChange, onAction, app, close }) {
  const names = state.profiles || [],
    details = state.profileDetails || [],
    selected = names.includes(state.profileChoice) ? state.profileChoice : '',
    info = details.find((x) => x.name === selected),
    name = state.profileName,
    duplicate = matchingName(names, name),
    pending = state.profilePending,
    confirm = state.profileConfirm;
  const choose = (value) => onChange({ profileChoice: value, profileConfirm: null, profileRename: false, profileName: '' });
  const request = (op, payload, label) => onChange({ profileConfirm: { op, payload, label } });
  const count = n=>n+' '+(n===1?'game':'games');
  const before = n=>details.find(v=>v.name===n)?.count;
  const replacement = n=>'Update “'+n+'” from '+count(before(n)??0)+' to '+count(state.queue.length)+'? This replaces its games, times and preferences.';
  const submit = () => {
    if (!validName(name)) return;
    if (state.profileRename) {
      if (duplicate && duplicate !== selected) return;
      onAction('renameProfile', { name: selected, newName: name.trim() });
      return;
    }
    if (duplicate)
      request('saveProfile', { name: duplicate, overwrite: true }, replacement(duplicate));
    else onAction('saveProfile', { name: name.trim(), overwrite: false });
  };
  if (app) {
    const rename=state.profileRename;
    const editing=!selected||rename;
    const invalid=!!duplicate&&(!rename||selected!==duplicate);
    const blocked=pending||!!state.randomDraft||!validName(name)||invalid||
      (!rename&&(!state.queue.length||names.length>=50));
    const reset=()=>onChange({profileName:'',profileConfirm:null,profileRename:false});
    const actions=confirm?<div className="profile-actions profile-confirm">
      <button className="btn flat" onClick={reset} disabled={pending}>Cancel</button>
      <button className="btn primary" disabled={pending||(confirm.op==='loadProfile'&&state.rotation)||(confirm.op==='saveProfile'&&!!state.randomDraft)}
        onClick={()=>onAction(confirm.op,confirm.payload)}>Confirm</button>
    </div>:editing?<div className="profile-actions">
      <button className="btn flat" onClick={rename?reset:close} disabled={pending}>Cancel</button>
      <button className="btn primary" disabled={blocked} onClick={submit}>{rename?'Rename':'Save as new'}</button>
    </div>:<div className="profile-actions">
      <button className="btn flat" disabled={pending} onClick={()=>request('deleteProfile',{name:selected},'Delete “'+selected+'”? Your current queue will not change.')}>Delete…</button>
      <button className="btn flat" disabled={pending} onClick={()=>onChange({profileRename:true,profileName:selected,profileConfirm:null})}>Rename…</button>
      <button className="btn flat" disabled={pending||!!state.randomDraft||!state.queue.length} onClick={()=>request('saveProfile',{name:selected,overwrite:true},replacement(selected))}>Update…</button>
      <button className="btn primary" disabled={pending||state.rotation} onClick={()=>request('loadProfile',{name:selected},'Load “'+selected+'” and replace '+count(state.queue.length)+' with '+count(info?.count??0)+'? Undo restores the previous queue.')}>Load…</button>
    </div>;
    const current=!selected||confirm?.op==='saveProfile';
    const list=current?state.queue:(info?.titles||[]).map(title=>({title,id:app.games().find(g=>g.name===title)?.id}));
    return <Modal kind="queue-dialog saved-queues" wide title={selected||'Save current queue'} close={close} foot={actions}>
      {editing?<label className="field">Queue name<input data-initial aria-label="Profile name" placeholder="Evening rotation"
        value={name} disabled={pending} maxLength={60} onChange={e=>onChange({profileName:e.target.value})}
        onKeyDown={e=>{if(e.key==='Enter'&&!blocked)submit()}}/></label>:
        <p>{confirm?.label||(state.rotation?'Stop rotation before loading this queue.':'Includes durations, locks and rotation preferences.')}</p>}
      {invalid&&<p className="warn">That name is in use.</p>}
      {state.randomDraft&&<p className="warn">Finish editing the time range before saving.</p>}
      {info&&!current&&<p className="profile-summary">{count(info.count)} · {duration(info.minutes)} · {info.locked} locked
        {info.repeat!=null&&(info.repeat?' · Repeat on':' · Repeat off')}{info.random!=null&&(info.random?' · Random on':' · Random off')}</p>}
      {list.map((row,i)=>{
        const game=row.id&&app.game(row.id);
        return <div className="minirow" key={i}>
          {game?<span className="thumb"><Art id={game.id} illustrated={hasPrototypeArt(game)||game.artSource===false}/></span>:<I n="Folder"/>}
          <span>{row.title||game?.name}</span>
          {row.locked&&<I n="Lock" s={14}/>}{row.minutes!=null&&duration(row.minutes)}
        </div>
      })}
      {!current&&info?.count>list.length&&<small>+ {info.count-list.length} more</small>}
      {pending?<p role="status">Saving changes…</p>:state.toast&&<p role="status">{state.toast}</p>}
    </Modal>;
  }
  return (
    <div className="saved-queues saved-slim">
      <div className="new-queue-line">
      <label className="profile-field">
        <input
          aria-label="Profile name"
          placeholder={state.profileRename ? 'New queue name' : 'Name this queue'}
          maxLength={60}
          value={name}
          disabled={pending}
          onChange={(e) => onChange({ profileName: e.target.value, profileConfirm: null })}
          onKeyDown={(e) => {
            if (
              e.key === 'Enter' &&
              !pending && !state.randomDraft &&
              validName(name) &&
              (state.profileRename || (state.queue.length && (names.length < 50 || duplicate)))
            )
              submit();
          }}
        />
      </label>
      <div className="profile-actions">
        <button
          className="btn primary"
          disabled={
            pending || !!state.randomDraft ||
            !validName(name) ||
            (state.profileRename
              ? !!duplicate && duplicate !== selected
              : !state.queue.length || (names.length >= 50 && !duplicate))
          }
          onClick={submit}
        >
          {state.profileRename ? 'Rename' : duplicate ? 'Overwrite…' : 'Save as new'}
        </button>
        {state.profileRename && (
          <button className="btn" onClick={() => onChange({ profileRename: false, profileName: '' })}>
            Cancel rename
          </button>
        )}
      </div>
      </div>
      {state.randomDraft && <span className="small muted">Finish editing the time range before saving.</span>}
      {names.length>0 && <label className="profile-field">
        <select aria-label="Saved profile" value={selected} disabled={pending} onChange={(e) => choose(e.target.value)}>
          <option value="">Choose a saved queue</option>
          {names.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>}
      {info && (
        <div className="profile-preview">
          <span>
            {count(info.count)} · {duration(info.minutes)} · {info.locked} locked
          </span>
          <span>
            {info.repeat == null ? 'Repeat not saved' : info.repeat ? 'Repeat on' : 'Repeat off'} ·{' '}
            {info.random == null ? 'Random settings not saved' : info.random ? 'Random on' : 'Random off'}
          </span>
          {info.titles?.length > 0 && (
            <details className="profile-titles"><summary>View games</summary>
              {info.titles.map((x, i) => (
                <span key={i}>
                  {i + 1}. {x}
                </span>
              ))}
              {info.count > info.titles.length && <span>+ {info.count - info.titles.length} more</span>}
            </details>
          )}
        </div>
      )}
      {(selected || state.rotation) && !confirm && !state.profileRename && <div className="profile-actions">
        <button
          className="btn"
          disabled={pending || !selected || state.rotation}
          onClick={() =>
            request(
              'loadProfile',
              { name: selected },
              'Load “' + selected + '” and replace '+count(state.queue.length)+' with '+count(info?.count??0)+'? Undo restores the previous queue.',
            )
          }
        >
          Load…
        </button>
        {selected && <>
        <button
          className="btn"
          disabled={pending || !!state.randomDraft || !selected || !state.queue.length}
          onClick={() =>
            request('saveProfile', { name: selected, overwrite: true }, replacement(selected))
          }
        >
          Update…
        </button>
        <button
          className="btn"
          disabled={pending || !selected}
          onClick={() => onChange({ profileRename: true, profileName: selected, profileConfirm: null })}
        >
          Rename…
        </button>
        <button
          className="btn profile-delete"
          disabled={pending || !selected}
          onClick={() =>
            request('deleteProfile', { name: selected }, 'Delete “' + selected + '”? Your current queue will not change.')
          }
        >
          Delete…
        </button></>}
      </div>}
      {state.rotation && <p className="small muted">Stop the rotation before loading a saved queue.</p>}
      {confirm && (
        <div className="profile-confirm" role="group" aria-label="Confirm profile action">
          <p>{confirm.label}</p>
          <div className="profile-actions">
            <button className="btn primary" disabled={pending || (confirm.op==='loadProfile'&&state.rotation) || (confirm.op==='saveProfile'&&!!state.randomDraft)} onClick={() => onAction(confirm.op, confirm.payload)}>
              Confirm
            </button>
            <button className="btn" disabled={pending} onClick={() => onChange({ profileConfirm: null })}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {pending && (
        <p role="status" className="small muted">
          Saving changes…
        </p>
      )}
    </div>
  );
}
function NotesPage({ game, games, state, onChange, onAction }) {
  const [query,setQuery]=useState(''),[kind,setKind]=useState('All'),[status,setStatus]=useState('All');
  const [chosen,choose]=useState(''),[onlyPinned,filterPinned]=useState(false);
  const [showExport,setShowExport]=useState(false),[copyStatus,setCopyStatus]=useState('');
  const [confirm,ask]=useState(null),[gameSearch,findGame]=useState('');
  const d=state.noteDraft,notes=state.notes,dirty=noteChanged(d,notes);
  const [editing,edit]=useState(dirty||!!state.openNote);
  const byId=R.useMemo(()=>new Map(games.map(g=>[g.id,g])),[games]);
  const options=R.useMemo(()=>games.filter(g=>g.name.toLowerCase().includes(gameSearch.trim().toLowerCase())).slice(0,60),[gameSearch,games]);
  const linked=id=>byId.get(state.noteLinks[id]);
  const pinned=id=>state.pinned.includes(id);
  const gameIds=[...new Set(notes.map(n=>linked(n.id)?.id).filter(Boolean))];
  const filtered=filterNotes(notes,'',kind,status).filter(n=>
    (!chosen||linked(n.id)?.id===chosen)&&(!onlyPinned||pinned(n.id))&&
    [n.title,n.body,n.kind,linked(n.id)?.name].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  ).sort((a,b)=>Number(pinned(b.id))-Number(pinned(a.id)));
  const exportText=filtered.map(n=>'['+n.kind+' / '+(n.resolved?'Resolved':'Open')+'] '+(n.title||'Untitled')+'\n'+n.body).join('\n\n---\n\n');
  const savePending=useRef(false);
  R.useEffect(()=>{
    if(!savePending.current||state.notePending)return;
    savePending.current=false;
    if(!state.notesError&&!dirty){
      edit(false);ask(null);setQuery('');choose('');setStatus('All');setKind('All');filterPinned(false);
    }
  },[notes,state.notePending,state.notesError]);
  const take=n=>{onChange({noteDraft:n});ask(null);findGame('');edit(true)};
  const open=n=>{
    if(state.notePending)return;
    if(dirty){edit(true);ask({next:n});return}
    take({...n,linkedGame:state.noteLinks[n.id]||chosen});
  };
  const save=(op,payload)=>{
    savePending.current=true;
    onAction(op,payload);
  };
  const close=()=>{if(!state.notePending){edit(false);ask(null)}};
  const setDraft=x=>{ask(null);onChange({noteDraft:{...d,...x}})};
  const locked=state.notePending||!state.notesReady;
  const cannotSave=locked||(!d.title.trim()&&!d.body.trim());
  const selected=d.linkedGame??state.noteLinks[d.id]??'';
  const noteError=state.notesError&&<p className="warn" role="alert">{state.notesError} <button className="btn flat link" onClick={()=>onAction('notesRead',{})}>Try again</button></p>;
  return <>
    <Heading title="Notes" sub={<span className="count">{filtered.length}</span>}>
      {dirty&&<button className="btn flat" onClick={()=>edit(true)}>Resume draft</button>}
      <button className="btn primary" disabled={locked} onClick={()=>open(emptyNote())}><I n="Plus"/>New note</button>
    </Heading>
    <div className="htools flex wrap">
      <input placeholder="Search notes and games" type="search" aria-label="Search notes" value={query} onChange={e=>setQuery(e.target.value)}/>
      <select aria-label="Game" value={chosen} onChange={e=>choose(e.target.value)}>
        <option value="">All games</option>{gameIds.map(id=><option key={id} value={id}>{game(id).name}</option>)}
      </select>
      <button className="btn flat" aria-pressed={onlyPinned} onClick={()=>filterPinned(!onlyPinned)}><I n="Pin"/>Pinned</button>
    </div>
    {!editing&&noteError}
    {filtered.length?<div className="cards">{filtered.map(n=>
      <button key={n.id} className="panel inset paper noteTile" onClick={()=>open(n)}>
        <span className="spread"><small>{n.updatedUtc?new Date(n.updatedUtc).toLocaleString(undefined,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'—'}</small>{pinned(n.id)&&<I n="Pin" s={16}/>}</span>
        <b>{n.title||'Untitled note'}</b><span>{n.body||'No text yet'}</span>
        <span className="flex">{linked(n.id)&&<span className="thumb"><Art id={linked(n.id).id}/></span>}
          <small>{linked(n.id)?.name||'General'}{n.kind!=='Note'&&' · '+n.kind}{n.resolved&&' · Resolved'}</small></span>
      </button>)}</div>:<div className="empty"><I n="NotebookPen" s={30}/><h2>{notes.length?'No matching notes':'Your notebook is empty'}</h2><p>Create a note or change your filters.</p></div>}
    {!!notes.length&&<details className="help historyTotals"><summary>Categories, status and export{kind!=='All'||status!=='All'?' · Filtered':''}</summary>
      <div className="flex wrap">
        <select aria-label="Note category filter" value={kind} onChange={e=>setKind(e.target.value)}>{['All','Note','Bug','Idea'].map(x=><option key={x}>{x}</option>)}</select>
        <select aria-label="Note status filter" value={status} onChange={e=>setStatus(e.target.value)}>{['All','Open','Resolved'].map(x=><option key={x}>{x}</option>)}</select>
        <button className="btn secondary" disabled={!filtered.length} onClick={async()=>{
          setShowExport(true);
          try{await navigator.clipboard.writeText(exportText);setCopyStatus('Copied filtered notes')}
          catch{setCopyStatus('Select the text below to copy manually')}
        }}>Copy / export text</button>
        {showExport&&<><span role="status">{copyStatus}</span><textarea className="notes-export" aria-label="Exported notes text" readOnly value={exportText} onFocus={e=>e.target.select()}/></>}
      </div>
    </details>}
    {editing&&<Drawer kind="editor" title={d.id?'Edit note':'New note'} close={close} footer={confirm?
      <div className="confirmNote"><p>{confirm.remove?'Delete this note permanently?':'Discard unsaved changes and switch notes?'}</p>
        <div className="flex"><button className="btn primary" disabled={locked} onClick={()=>confirm.remove?save('notesDelete',{id:d.id}):take(confirm.next)}>Confirm</button>
          <button className="btn secondary" onClick={()=>ask(null)}>Cancel</button></div>
      </div>:<>
        <button className="btn flat" disabled={!d.id||locked} onClick={()=>ask({remove:true})}><I n="Trash2"/>Delete</button>
        {d.id&&<button className="btn secondary" disabled={cannotSave} onClick={()=>save('notesCreate',{...d,id:''})}>Save as new</button>}
        <button className="btn primary" disabled={cannotSave} onClick={()=>save(d.id?'notesUpdate':'notesCreate',d)}>{d.id?'Save changes':'Add note'}</button>
      </>}>
      <div className="spread"><small>{state.notePending?'Saving…':dirty?(state.draftError?'Unsaved changes':'Draft saved locally'):d.id?'Saved locally':'Draft'}</small>
        <div className="flex tiny">
          {d.id&&<button className="btn flat icon" aria-label="Pin note" aria-pressed={pinned(d.id)} onClick={()=>onChange({pinned:pinned(d.id)?state.pinned.filter(i=>i!==d.id):[...state.pinned,d.id]})}><I n="Pin"/></button>}
          <button className="btn flat" onClick={async()=>{try{await navigator.clipboard.writeText(d.title+'\n'+d.body);setCopyStatus('Copied')}catch{setCopyStatus('Select text to copy')}}}><I n="Copy"/>{copyStatus==='Copied'||copyStatus==='Select text to copy'?copyStatus:'Copy'}</button>
        </div>
      </div>
      {noteError}{state.draftError&&<p role="alert">{state.draftError}</p>}
      <label className="field">Title<input data-initial aria-label="Note title" maxLength={120} disabled={locked} value={d.title} placeholder="Untitled note" onChange={e=>setDraft({title:e.target.value})}/></label>
      <label className="field">Game
        <select aria-label="Linked game" disabled={locked} value={selected} onChange={e=>setDraft({linkedGame:e.target.value})}>
          <option value="">General note</option>
          {selected&&!options.some(g=>g.id===selected)&&<option value={selected}>{game(selected).name}</option>}
          {options.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        {games.length>60&&<input type="search" aria-label="Filter linked games" placeholder="Search the full library" value={gameSearch} onChange={e=>findGame(e.target.value)}/>}
      </label>
      {state.running&&state.current&&<button type="button" className="stamp-note" disabled={locked||d.body.length+game(state.current).name.length+clock(state.elapsed).length+7>10000}
        onClick={()=>{
          const g=game(state.current),body=(d.body?d.body+'\n':'')+'['+clock(state.elapsed)+'] '+g.name+' — ';
          if(body.length<=10000){
            setDraft({title:d.title||g.name.slice(0,120),body,linkedGame:selected||state.current});
            requestAnimationFrame(()=>{const el=document.querySelector('[aria-label="Note details"]');el?.focus();el?.setSelectionRange(body.length,body.length)});
          }
        }}><Art id={state.current}/><span>{game(state.current).name}</span><b>{clock(state.elapsed)}</b><Icon name="plus" size={16}/> Insert timestamp</button>}
      <label className="field">Note<textarea aria-label="Note details" rows={12} disabled={locked} value={d.body} maxLength={10000} placeholder="Write a note…" onChange={e=>setDraft({body:e.target.value})}/></label>
      <div className="spread noteStatus">
        <select aria-label="Note category" disabled={locked} value={d.kind} onChange={e=>setDraft({kind:e.target.value})}>{['Note','Bug','Idea'].map(x=><option key={x}>{x}</option>)}</select>
        <label><input type="checkbox" checked={d.resolved} disabled={locked} onChange={e=>setDraft({resolved:e.target.checked})}/> Resolved</label>
        <small>{d.body.length} / 10,000</small>
      </div>
    </Drawer>}
  </>
}
module.exports = { SavedQueues, NotesPage };
