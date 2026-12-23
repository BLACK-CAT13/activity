import {I} from './prototype';
import {Heading,Choices,Drawer} from './tools-parity';
import React, { useMemo, useState, useEffect, useRef } from 'react';
import { CalendarStrip } from './insights';
const { Button, Icon, Art, live, post } = require('./elements.tsx');
const { historyFor, span, clock } = require('./studio-model.js');

function Detail({ app, g }) {
  const s = app.state,
    ref = useRef(null);
  useEffect(() => {
    const dlg = ref.current;
    dlg.showModal();
    return () => dlg.close();
  }, []);
  const close = () => app.setState({ detailId: null });
  const rules=useMemo(()=>app.games().filter(x=>(x.appId||x.id)===(g.appId||g.id)),[app.games(),g.id]);
  const gameKey=g.appId||g.id;
  const inQueue = s.queue.findIndex((x) => app.appId(x.id) === (g.appId || g.id));
  const records = s.records.filter((x) => (x.appId || x.id) === (g.appId || g.id));
  const total = records.reduce((t, x) => t + (x.hours || 0) * 3600, 0);
  return (
    <dialog
      ref={ref}
      className="game-detail"
      aria-label={g.name + ' details'}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="detail-sheet">
        <div className="detail-cover">
          <Art id={g.id} />
          <button
            className="icon-btn glass detail-edit-cover"
            aria-label="Edit cover"
            title="Edit cover"
            onClick={() => app.setState({ coverId: g.id })}
          >
            <Icon name="picture" />
          </button>
          <button className="icon-btn glass" aria-label="Close details" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        <section>
          <div className="detail-title">
            <h2>{g.name}</h2>
            <button
              className={'icon-btn favorite ' + (s.favorites.includes(g.id) ? 'hearted' : '')}
              aria-label="Favorite game"
              aria-pressed={s.favorites.includes(g.id)}
              onClick={() => app.fav(g.id)}
            >
              <Icon name="heart" />
            </button>
          </div>
          <p className="muted">
            {[g.genre, g.year || '', g.publisher].filter(Boolean).join(' · ') || 'No store details cached'}
          </p>
          <div className="detail-controls">
            <Button
              icon="play"
              kind="primary"
              disabled={live && (s.running || s.cleanupBlocked)}
              onClick={() => {
                close();
                app.start(g.id);
              }}
            >
              Start solo
            </Button>
            {inQueue >= 0 ? (
              <Button
                icon="check"
                onClick={() => {
                  close();
                  app.go('Rotation');
                }}
              >
                Queued · #{inQueue + 1}
              </Button>
            ) : (
              <Button icon="plus" onClick={() => app.add(g.id)}>
                Add to queue
              </Button>
            )}
          </div>
          {rules.length>1&&<label className="detail-option">Preferred game rule<select value={g.id} onChange={e=>app.setState({preferred:{...s.preferred,[gameKey]:e.target.value},detailId:e.target.value})}>{rules.map(x=><option value={x.id} key={x.id}>{x.path} · {x.status}</option>)}</select></label>}
          <label className="detail-option">Search aliases<input maxLength={150} placeholder="Short names or abbreviations" value={s.aliases[gameKey]||''} onChange={e=>app.setState({aliases:{...s.aliases,[gameKey]:e.target.value}})}/></label>
          <div className="new-actions"><Button icon="bookmark" onClick={()=>app.setState({tool:'collections'})}>Collect</Button>
          <Button icon="notes" onClick={()=>{const dirty=require('./studio-model.js').noteChanged(s.noteDraft,s.notes);app.go('Notes');if(!dirty)app.setState({noteDraft:{...require('./workspace-model.js').emptyNote(),linkedGame:g.id,title:g.name.slice(0,120)}});else app.toast('Save your existing draft before starting another note.')}}>Game note</Button></div>
          <dl>
            <dt>Local time</dt>
            <dd>
              {span(total)} · {records.length} sessions
            </dd>
            {records.length > 0 && (
              <>
                <dt>Last session</dt>
                <dd>{records[0].start}</dd>
              </>
            )}
            <dt>Application</dt>
            <dd>{g.appId || g.id}</dd>
            <dt>Game rule</dt>
            <dd>{g.path}</dd>
            <dt>Compatibility</dt>
            <dd>
              {g.status}{' '}
              {live && (
                <button className="text-button" onClick={() => post('compat', { id: g.id })}>
                  Record observation
                </button>
              )}
            </dd>
            {g.steamId && (
              <>
                <dt>Steam ID</dt>
                <dd>
                  {g.steamId}
                  {g.installed ? ' · Manifest found' : ''}
                </dd>
              </>
            )}
            {!!g.critic && (
              <>
                <dt>Critic score</dt>
                <dd>{g.critic} / 100</dd>
              </>
            )}
            {!!g.rank && (
              <>
                <dt>Steam chart</dt>
                <dd>#{g.rank}</dd>
              </>
            )}
          </dl>
          <p className="footnote">Compatibility reflects your own observations. Each game can appear once in a rotation.</p>
        </section>
      </div>
    </dialog>
  );
}

const filterFields = ['collection','search', 'filter', 'gameType', 'genreFilter', 'yearFilter', 'hideFailed', 'hideQueued', 'sortOrder'];
function SavedViews({ app }) {
  const [name, setName] = useState('');
  const views = app.state.views;
  const save = () => {
    const title = name.trim();
    if (!title) return;
    if (views.some((v) => v.title.toLowerCase() === title.toLowerCase())) return app.toast('This name is already used.');
    if (views.length >= 24) return app.toast('Remove a saved filter before adding another.');
    const filters = Object.fromEntries(filterFields.map((k) => [k, app.state[k]]));
    app.setState({ views: [...views, { title, filters }] });
    setName('');
  };
  return (
    <div className="saved-filters">
      {views.map((v) => (
        <span className="saved-filter" key={v.title}>
          <button onClick={() => app.setState({ collection:'',...v.filters, pageIndex: 0, pageJump: '1', randomPreview: null })}>
            <Icon name="bookmark" size={14} />
            {v.title}
          </button>
          <button
            aria-label={'Remove filter ' + v.title}
            onClick={() => app.setState({ views: views.filter((x) => x.title !== v.title) })}
          >
            <Icon name="close" size={13} />
          </button>
        </span>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input
          aria-label="Filter name"
          value={name}
          placeholder="Name these filters"
          maxLength={32}
          onChange={(e) => setName(e.target.value)}
        />
        <Button disabled={!name.trim()}>Save filters</Button>
      </form>
    </div>
  );
}
function History({ app }) {
  const {records,recap} = app.state;
  const [query,setQuery]=useState(''),[outcome,setOutcome]=useState(''),[range,setRange]=useState(30);
  const [page,setPage]=useState(0),[day,setDay]=useState(''),[exported,setExported]=useState(false);
  const today = new Date().toDateString();
  const all=useMemo(()=>historyFor(records,query,range,outcome),[records,query,range,outcome,today]);
  const results=useMemo(()=>[...new Set(records.map(r=>r.result).filter(Boolean))].sort(),[records]);
  const {rows,top,seconds,complete}=useMemo(()=>day?historyFor(all.rows.filter(r=>r.start?.slice(0,10)===day),'',0,''):all,[all,day]);
  const pages=Math.max(1,Math.ceil(rows.length/40)),index=Math.min(page,pages-1);
  const filter=(set,v)=>{set(v);setPage(0);setDay('')};
  const reset=()=>{filter(setRange,30);setQuery('');setOutcome('')};
  const data=useMemo(()=>exported?JSON.stringify(rows.map(({name,start,hours,result})=>({name,start,hours,result})),null,2):'',[exported,rows]);
  const summary=[['Time played',clock(seconds)],['Sessions',complete],['Games',top.length],['Most played',top[0]?.name||'—']];
  return <>
    <Heading title="History">
      <button className="btn flat" disabled={!recap} onClick={()=>app.setState({tool:'recap'})}><I n="ClipboardList"/>Last recap</button>
      <button className="btn secondary" onClick={()=>setExported(true)}><I n="FileDown"/>Export</button>
    </Heading>
    <div className="htools flex wrap">
      <input type="search" aria-label="Search history" placeholder="Search history" value={query} onChange={e=>filter(setQuery,e.target.value)}/>
      <select aria-label="History range" value={range===0||range===1?range:'range'} onChange={e=>filter(setRange,e.target.value==='range'?30:+e.target.value)}>
        <option value="range">All sessions</option><option value={1}>Today</option><option value={0}>All time</option>
      </select>
      <select aria-label="History outcome" value={outcome} onChange={e=>filter(setOutcome,e.target.value)}>
        <option value="">All outcomes</option>{results.map(r=><option key={r}>{r}</option>)}
      </select>
      <Choices all={['7 days','30 days','90 days']} label="Session period" value={range+' days'} set={v=>filter(setRange,parseInt(v))}/>
    </div>
    <section className="panel inset hist">
      <div className="summaryGrid">{summary.map(([title,value])=><div className="two" key={title}><small>{title}</small><b title={String(value)}>{value}</b></div>)}</div>
      <CalendarStrip key={JSON.stringify([query,range,outcome])} records={all.rows} day={day} range={range} onDay={v=>{setPage(0);setDay(v)}}/>
    </section>
    <div className="spread striphead"><h2>Session log <small>{rows.length}</small></h2><small>Local time</small></div>
    {rows.length?<div className="panel table">{rows.slice(index*40,index*40+40).map((r,i)=>
      <button key={[index,i,r.id,r.start].join('-')} className="logrow" aria-label={'Inspect '+r.name}
        title={app.known(r.id)?'View game details':'Game absent from catalogue'} aria-disabled={!app.known(r.id)}
        onClick={()=>app.known(r.id)&&app.setState({detailId:r.id})}>
        <span className="thumb"><Art id={r.id}/></span>
        <span className="two"><b>{r.name||'Unknown game'}</b><small>{r.hours==null?'End not recorded':'Local session'}</small></span>
        <small>{r.start}</small><span className={r.result==='Completed'?'green':''}>{r.result||'Unknown outcome'}</span>
        <b>{r.hours==null?'—':clock(r.hours*3600)}</b><I n="ChevronRight" s={14}/>
      </button>)}</div>:<div className="empty"><I n="History" s={30}/><h2>{records.length?'No matching sessions':'No sessions yet'}</h2>
        <button className="btn secondary" onClick={records.length?reset:()=>app.go('Library')}>{records.length?'Clear filters':'Browse library'}</button>
    </div>}
    {pages>1&&<div className="pagination-bar">
      <Button disabled={!index} onClick={()=>setPage(index-1)}>Previous</Button>Page {index+1} of {pages}
      <Button disabled={index+1>=pages} onClick={()=>setPage(index+1)}>Next page</Button>
    </div>}
    {!!rows.length&&<details className="help historyTotals"><summary>Session details and top games</summary>
      <p>Totals use completed local segments. Pausing and resuming creates separate records. Average duration {complete?span(seconds/complete):'—'}.</p>
      {top.slice(0,3).map(t=><button className="btn flat" key={t.id} onClick={()=>filter(setQuery,t.name||'')}>{t.name} · {span(t.seconds)}</button>)}
      <button className="btn secondary" onClick={reset}>Reset filters</button>
    </details>}
    {exported&&<Drawer kind="center export" title="Export history" close={()=>setExported(false)}
      footer={<><button className="btn flat" onClick={()=>setExported(false)}>Close</button>
        <button className="btn secondary" disabled={!rows.length} onClick={async()=>{
          try{await navigator.clipboard.writeText(data);app.toast('Copied selected history');setExported(false)}
          catch{document.getElementById('export-json')?.select();app.toast('Text selected. Copy it from the text box.')}
        }}>Copy JSON</button></>}>
      <p>{rows.length} records match your filters. Start times are local.</p>
      <textarea readOnly aria-label="History JSON" id="export-json" rows={10} value={data} onFocus={e=>e.target.select()}/>
    </Drawer>}
  </>
}
function QuickPlay({ app, game }) {
  const s = app.state;
  const [mode, setMode] = useState('Favorites');
  const ids = mode === 'Favorites' ? s.favorites : s.records.map((x) => x.id);
  const list = app.unique(ids.filter(app.known).map(game)).slice(0, 20);
  const queued = new Set(s.queue.map((x) => app.appId(x.id)));
  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>Quick launch</h2>
        <select aria-label="Quick launch source" value={mode} onChange={(e) => setMode(e.target.value)}>
          <option>Favorites</option>
          <option>Recent sessions</option>
        </select>
      </div>
      {!list.length && (
        <div className="empty">
          <strong>{mode === 'Favorites' ? 'No favorites yet' : 'No recent titles'}</strong>
          <Button icon="library" onClick={() => app.go('Library')}>
            Browse games
          </Button>
        </div>
      )}
      {list.map((g) => (
        <div className="quick-game" key={g.id}>
          <button className="session-return" onClick={() => app.setState({ detailId: g.id })}>
            <Art id={g.id} />
            <span>
              <strong>{g.name}</strong>
              <small>{g.genre || g.path}</small>
            </span>
          </button>
          <button
            className="icon-btn"
            aria-label={'Queue ' + g.name}
            disabled={queued.has(g.appId || g.id)}
            onClick={() => app.add(g.id)}
          >
            <Icon name={queued.has(g.appId || g.id) ? 'check' : 'plus'} />
          </button>
          <button
            className="icon-btn play-mini"
            aria-label={'Launch ' + g.name}
            disabled={s.running || s.startPending || s.cleanupBlocked}
            onClick={() => app.start(g.id)}
          >
            <Icon name="play" size={16} />
          </button>
        </div>
      ))}
    </section>
  );
}
module.exports = { Detail, History, SavedViews, QuickPlay };
