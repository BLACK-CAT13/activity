import React, {useRef, useState, useEffect, useLayoutEffect, useMemo} from 'react';
import {B,I,Logo,Modal} from './prototype';
import {Art,live,post} from './elements';
import {hasPrototypeArt} from './covers';
import {rotationTime, clock, span} from './studio-model';
import {timerStatus,pauseText} from './sessions';
import {percent,secondary} from './visual-system';
import {libraryDefaults} from './library';

const Cover=({g})=><Art id={g.id} illustrated={hasPrototypeArt(g)||g.artSource===false||!live}/>;
const textTime=n=>clock(n).replace(/^00:/,'');
const minutes=n=>n>=60?span(n):'0m';
const goLibrary=(app,filter='All games')=>{
  app.go('Library');
  app.setState({...libraryDefaults,filter,sortOrder:filter==='Recent'?'Recent sessions':'Most played'});
};
const mini=()=>post('windowCommand',{action:'mini'});

export function StudioHeader({app,draft}){
 const s=app.state,route=s.page==='Overview'?'Studio':s.page==='Favorites'?'Library':s.page;
 const integrated=live&&s.theme.chrome!=='native'&&!window.activityDemo;
 const [info,open]=useState(false),anchor=useRef(null);
 useEffect(()=>{
   if(!info)return;
   const dismiss=e=>{if(e.type==='keydown'?e.key==='Escape':!anchor.current?.contains(e.target))open(false)};
   document.addEventListener('pointerdown',dismiss);
   document.addEventListener('keydown',dismiss);
   return ()=>{document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',dismiss)};
 },[info]);
 const change=(patch)=>{open(false);app.go('Overview');app.setState(patch)};
 return <>
 <header className={'top protoMast '+(integrated?'window-chrome ':'')+(s.sidebarMini?'tight-nav':'')}
   onPointerDown={e=>{if(integrated&&e.button===0&&!e.target.closest('button,nav,aside'))post('windowCommand',{action:e.detail===2?'maximize':'drag'})}}>
  <div className="flex protoBrand"><Logo/><div ref={anchor} className="versionBox">
  <button className="pretag" title="Session status" aria-label="Session status" aria-expanded={info} onClick={()=>open(!info)}>{s.appVersion||'7.0'} <I n="ChevronDown" s={12}/></button>
  {info&&<aside className="panel inset diagnostics">
    <strong>Session status</strong>
    <p>Discord · {s.discord==null?'Checking':s.discord?'Online':'Offline'}</p>
    <p>Worker · {s.running?s.paused?'Paused':'Active':'Idle'}</p>
    <p>Game detected · {s.monitorKnown?s.realGame||'None':'Unavailable'}</p>
    <small>{s.catalogueStatus} · {app.games().length.toLocaleString()} rules</small>
    <B icon="MonitorPlay" cls="flat" onClick={()=>change({theater:true})}>Theater</B>
    <B icon="PanelsTopLeft" cls="flat" onClick={()=>change({studio:true,legacyDesk:true})}>Classic studio</B>
    <B icon="LayoutDashboard" cls="flat" onClick={()=>change({board:true})}>My dashboard</B>
    <B icon="SlidersHorizontal" cls="flat" onClick={()=>change({board:true,editDashboard:true})}>Customize dashboard</B>
    <B icon="Heart" cls="flat" onClick={()=>{open(false);goLibrary(app,'Favorites')}}>Favorites</B>
    {live&&<B icon="PictureInPicture2" cls="flat" onClick={()=>{open(false);mini()}}>Mini player</B>}
    <B icon="PanelLeft" cls="flat" onClick={app.toggleSidebar}>{s.sidebarMini?'Expand navigation':'Compact navigation'}</B>
    <B icon="Settings" cls="flat" onClick={()=>{open(false);app.go('Settings')}}>Diagnostics</B>
    <small>Developed by BLACK CAT</small>
  </aside>}</div></div>
  <nav className="mainnav" aria-label="Workspace">{['Studio','Library','Player','Rotation','History'].map((r,i)=>
    <B key={r} label={r==='Player'?'Overview':r} title={r} cls="flat" icon={['LayoutDashboard','LibraryBig','CirclePlay','ListVideo','History'][i]} aria-pressed={route===r}
     onClick={()=>app.go(r==='Player'?'Overview':r)}><span>{r}</span>{r==='Rotation'&&s.queue.length>0&&<small>{s.queue.length}</small>}</B>)}</nav>
  <div className="topright">{[['Notes','NotebookPen'],['Resources','Activity'],['Appearance','Palette'],['Settings','Settings']].map(([r,icon])=>
   <B key={r} cls={'flat '+(draft&&r==='Notes'?'unsaved':'')} label={r} aria-pressed={route===r||(r==='Appearance'&&s.appearance)} icon={icon} s={19} onClick={()=>r==='Appearance'?app.setState({appearance:true}):app.go(r)}/>)}
  {integrated&&<div className="window-actions">{[['minimize','Minimize window','Minus'],['maximize','Maximize or restore window',s.windowMaximized?'Copy':'Square'],['close','Close window','X']].map(([action,label,icon])=>
    <button className={action==='close'?'window-close':''} aria-label={label} title={label} key={action} onClick={()=>post('windowCommand',{action})}><I n={icon} s={14}/></button>)}</div>}
  </div>
 </header>
 {integrated&&['left','right','top','bottom','topLeft','topRight','bottomLeft','bottomRight'].map(edge=><div key={edge} className={'window-edge edge-'+edge} onPointerDown={e=>{if(!e.button){e.preventDefault();post('windowCommand',{action:edge})}}}/>)}
 </>;
}

function SessionControls({app,tiny=false}){
 const s=app.state, rotation=s.rotation, waiting=s.paused&&!s.manualPaused&&live;
 return <div className="flex homeTransport">
     <B cls="primary" solid label={s.paused?'Resume':'Pause'} icon={s.paused?'Play':'Pause'} disabled={waiting||s.cleanupBlocked} onClick={()=>live?post('pause'):app.setState({paused:!s.paused})}>{!tiny&&(waiting?'Waiting':s.paused?'Resume':'Pause')}</B>
     {rotation&&<B cls="secondary" icon="SkipForward" label="Next" disabled={s.paused||s.cleanupBlocked} onClick={app.next}/>}
     <B cls="secondary" icon="Square" label="Stop" onClick={()=>live?post('stop'):app.setState({running:false,paused:false,rotation:false})}/>
     <B cls="flat" icon="Timer" label="Session timer" aria-pressed={!!timerStatus(s)} onClick={()=>{app.go('Overview');app.setState({playerSheet:'timer'})}}/>
   </div>;
}

export function CompactBar({app}){
 const s=app.state;
 if(!s.running||s.page==='Overview')return null;
 const g=app.game(s.current),time=s.rotation?s.remaining:s.elapsed;
 const progress=s.rotation&&s.duration?Math.max(0,Math.min(100,100*s.elapsed/s.duration)):0;
 return <div className="floating dock" role="region" aria-label="Current session">
  <button className="flex" title="Back to current activity" onClick={()=>app.go('Overview')}>
   <span className="thumb"><Cover g={g}/></span>
   <span className="two"><b>{g.name}</b><small>{s.paused?pauseText(s)+' · ':''}{textTime(time)} {s.rotation?'left':'elapsed'}</small></span>
  </button>
  <SessionControls app={app} tiny/>
  {live&&<B icon="PictureInPicture2" cls="flat" label="Mini player" onClick={mini}/>}
  <div className="track"><i style={{width:progress+'%'}}/></div>
 </div>
}

function Hero({app}){
 const s=app.state, {current}=rotationTime(s), id=s.running?s.current:s.queue[0]?.id;
 if(!id)return <section className="panel heroempty"><div className="empty"><I n="ListPlus" s={30}/><h2>Build your first rotation</h2><p>Choose games in the Library or fit a selection to your available time.</p><div><B cls="primary" icon="Library" onClick={()=>goLibrary(app)}>Browse library</B><B cls="secondary" icon="Sparkles" onClick={()=>app.setState({tool:'smart'})}>Smart rotation</B></div></div></section>;
 const g=app.game(id), favorite=s.favorites.includes(id), rotation=s.running?s.rotation:s.queue.length>1;
 const elapsed=s.running?s.elapsed:0, due=rotation?(s.running?s.duration:s.queue[0].minutes*60):0;
 const waiting=s.paused&&!s.manualPaused&&live;
 return <section className={'panel heroart '+(s.theme.ambient!==false?'ambient':'')}>
  {s.theme.ambient!==false&&<div className="atmos"><Cover g={g}/></div>}
  <button className={'portrait '+(s.theme.shape||'Square')} key={id} onClick={()=>app.setState({detailId:id})} aria-label={'Details · '+g.name}><Cover g={g}/></button>
  <div className="heroInfo">
   <div className="spread"><span className="eyeline" title={s.paused?pauseText(s):''}><i className={s.running&&!s.paused?'running':''}/>{s.running?s.paused?'Paused':'Playing':'Ready'} · {rotation?'Rotation '+(Math.max(0,current)+1)+' / '+s.queue.length:'Solo'}</span>
   <div className="flex tiny"><B icon="Heart" solid={favorite} label={(favorite?'Unfavorite ':'Favorite ')+g.name} cls={'flat '+(favorite?'hearted':'')} onClick={()=>app.fav(id)}/>
   {live&&<B icon="PictureInPicture2" cls="flat" label="Mini player" onClick={mini}/>}<B cls="flat" icon="Maximize" label="Open player" onClick={()=>app.go('Overview')}/></div></div>
   <h2 title={g.name}>{g.name}</h2>
   <div className="subtext">{[g.steamId?'Steam':g.publisher,g.genre].filter(Boolean).join(' · ')||'Local activity'}</div>
   <div className="progress"><div className="track"><i style={{width:(due?Math.min(100,elapsed*100/due):0)+'%'}}/></div>
   <div className="spread"><span>{textTime(elapsed)}</span><span>{waiting?pauseText(s):timerStatus(s)||(due?textTime(s.running?s.remaining:due)+' left':'Untimed')}</span></div></div>
   <div className="flex mainplay">{s.running?<SessionControls app={app}/>:<><B cls="primary start" icon="Play" solid disabled={s.startPending||s.queuePending||s.cleanupBlocked} onClick={()=>rotation?app.rotate():app.start(id)}>{rotation?'Start rotation':'Start solo'}</B>
   <B cls="secondary" icon="ListVideo" onClick={()=>app.go('Rotation')}>Edit queue</B></>}</div>
  </div>
 </section>
}

function PlayQueue({app}){
 const s=app.state,{current,total}=rotationTime(s),i=Math.max(0,current),active=useRef(null);
 useLayoutEffect(()=>{const e=active.current;if(e&&s.queueFollow){const k=e.parentNode;k.scrollTop=Math.max(0,e.offsetTop-(k.clientHeight-e.clientHeight)/2)}},[i,s.queue.length,s.queueFollow]);
 let wait=0;
 const shuffle=()=>{if(live)post('shuffle',{revision:s.queueRevision});else app.setState({queue:[...s.queue.slice(0,current+1),...s.queue.slice(current+1).reverse()]})};
 return <section className="panel widgetqueue"><div className="spread"><h2>Play queue <small>{s.queue.length}</small></h2>
 <div className="flex tiny"><B cls="flat" icon="Shuffle" label="Shuffle upcoming games" onClick={shuffle} disabled={s.queue.length-current-1<2||s.queuePending}/><B cls="flat" icon="Repeat" label="Repeat queue" aria-pressed={s.repeat} onClick={()=>live?post('repeat',{value:!s.repeat}):app.setState({repeat:!s.repeat})}/><B icon="Pencil" cls="flat" label="Edit rotation" onClick={()=>app.go('Rotation')}/></div></div>
 <div className="wqrows">{s.queue.map(({id,minutes:m,locked},j)=>{
 const g=app.game(id),past=j<i,now=i===j,finish=current>=0&&!past&&!now&&(s.stopPolicy==='game'||(s.stopPolicy==='after'&&s.stopAtUtc&&Date.now()+wait*1000>=Date.parse(s.stopAtUtc)));
 const desc=past?'Played':now?(current>=0?s.paused?'Paused':'Now playing':'First up'):finish?'After stop':j===i+1?'Up next':'In '+textTime(wait);
 if(!past)wait+=j===current?s.remaining:m*60;
 return <button key={id} ref={now?active:null} className={'wrow '+(now?'selected':past||finish?'mutedrow':'')} onClick={()=>app.setState({detailId:id})} title={g.name}>
 <span className="rankNo">{now?<I n={current>=0?'AudioLines':'Play'} solid={current<0} s={15}/>:past?<I n="Check" s={15}/>:String(j+1).padStart(2,'0')}</span>
 <span className="thumb"><Cover g={g}/></span><span className="two"><b>{g.name}</b><small>{desc}</small></span>
 <span className="length">{locked&&<I n="Lock" s={13}/>}{s.queue.length>1||s.rotation?span(m*60):'Solo'}</span></button>})}
 {!s.queue.length&&<div className="empty"><I n="ListPlus" s={30}/><h2>No games queued</h2></div>}</div>
 <div className="spread qend"><B cls="flat" icon="Plus" onClick={()=>goLibrary(app)}>Add games</B><small>{s.queue.length===1&&!s.rotation?'Untimed solo':minutes(total)+' total'}</small></div></section>
}

import {dayKey} from './studio-model';
import {Plot} from './tools-parity';
const choices=['Recent','Favorites','Installed','Notes','Resources'];
const defaultWidgets=['Recent','Resources'];
const layoutKey='activity-studio-layout-v1';
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const valid=list=>Array.isArray(list)&&new Set(list).size===list.length&&list.every(k=>choices.includes(k));
function Layout({widgets,layouts,save,close}){
 const [name,input]=useState(''),[ask,confirm]=useState('');
 const set=w=>save(w,layouts);
 const move=(i,d)=>{const next=[...widgets];next.splice(i+d,0,...next.splice(i,1));set(next)};
 return <Modal kind="layout" title="Studio layout" close={close} foot={<><B cls="flat" onClick={()=>set(defaultWidgets)}>Restore default</B><B cls="primary" onClick={close}>Done</B></>}>
  <p>The player and play queue stay visible. Choose and arrange the sections below the player.</p>
  {[...widgets,...choices.filter(k=>!widgets.includes(k))].map((key,i)=><div key={key} className="option"><b>{key}</b><div className="flex tiny">
  {widgets.includes(key)&&[-1,1].map(d=><B key={d} cls="flat" icon={d<0?'ChevronUp':'ChevronDown'} disabled={i+d<0||i+d>=widgets.length} label={'Move '+key+(d<0?' up':' down')} onClick={()=>move(i,d)}/>)}
  <B cls="flat" icon={widgets.includes(key)?'Eye':'EyeOff'} label={'Show '+key} aria-pressed={widgets.includes(key)} onClick={()=>set(widgets.includes(key)?widgets.filter(x=>x!==key):[...widgets,key])}/></div></div>)}
  <hr/><h3>Saved layouts</h3><div className="flex layoutsave"><input aria-label="Layout name" placeholder="Layout name" value={name} maxLength={40} onChange={e=>input(e.target.value)}/>
  <B cls="secondary" disabled={!name.trim()||layouts.some(x=>x.name.toLowerCase()===name.trim().toLowerCase())} onClick={()=>{save(widgets,[...layouts,{name:name.trim(),widgets}]);input('')}}>Save</B></div>
  {layouts.map(l=><div key={l.name} className="option"><b>{l.name}</b><div className="flex"><B cls="secondary" onClick={()=>{set(l.widgets);confirm('')}}>Load</B>
  <B cls="flat" icon="Trash2" label={'Delete '+l.name} onClick={()=>{if(ask!==l.name)return confirm(l.name);save(widgets,layouts.filter(x=>x.name!==l.name));confirm('')}}>{ask===l.name?'Confirm':null}</B></div></div>)}
 </Modal>
}

function Shelf({app,name}){
 const s=app.state,[start,skip]=useState(0);
 const {list,last}=useMemo(()=>{
   const last=new Map(),byGame=new Map();
   for(const record of s.records){
     const key=record.appId||app.appId(record.id);
     if(!last.has(key)){last.set(key,record.start?.slice(0,10));byGame.set(key,record.id)}
   }
   const games=app.games();
   const list=name==='Recent'?[...byGame.values()].filter(app.known).map(app.game):
     name==='Favorites'?s.favorites.filter(app.known).map(app.game):games.filter(g=>g.installed);
   return {list:app.unique(list),last};
 },[name,s.records,s.favorites,app.games()]);
 const at=Math.min(start,Math.max(0,list.length-5)),today=dayKey(new Date());
 const ago=g=>{
  const date=last.get(app.appId(g.id));if(!date)return 'Not played';
  const d=Math.round((Date.parse(today)-Date.parse(date))/86400000);
  return d===0?'Today':d===1?'Yesterday':Number.isFinite(d)?d+'d ago':date;
 };
 const library=()=>goLibrary(app,name);
 return <section className="recentShelf"><div className="spread"><h2>{name==='Recent'?'Recently played':name}</h2>
 <div className="flex tiny"><B cls="flat link" onClick={library}>View all</B><B icon="ChevronLeft" cls="secondary" label={'Previous '+name} disabled={!at} onClick={()=>skip(Math.max(0,at-5))}/><B icon="ChevronRight" cls="secondary" label={'More '+name} disabled={at+5>=list.length} onClick={()=>skip(at+5)}/></div></div>
 <div className="sleeves">{list.slice(at,at+5).map(g=>{
 const index=s.queue.findIndex(r=>app.appId(r.id)===app.appId(g.id)),queued=index!==-1;
 const toggle=()=>{
   if(!queued)return app.add(g.id);
   if(index<=rotationTime(s).current)return app.toast('Only upcoming games can be removed here.');
   if(live)post('remove',{index,revision:s.queueRevision});
   else app.setState({queue:s.queue.filter((_,i)=>i!==index)});
 };
 return <div key={g.id}><button className="recentButton" title={g.name} onClick={()=>app.setState({detailId:g.id})}><span><Cover g={g}/></span><b>{g.name}</b></button>
 <B icon={queued?'Check':'Plus'} label={(queued?'Remove from queue · ':'Add to queue · ')+g.name} cls="glass" onClick={toggle}/><small>{ago(g)}</small></div>})}</div>
 {!list.length&&<B icon="Plus" cls="flat" onClick={()=>goLibrary(app)}>Find games</B>}</section>
}
const sensors={cpu:['CPU','Cpu'],gpu:['GPU','Gpu'],ram:['RAM','MemoryStick'],vram:['VRAM','HardDrive']};
function MonitorStrip({app}){
 const s=app.state,[bars,visible]=useMemo(()=>{
   const keys=Object.keys(sensors),saved=read('activity-resource-metrics',keys);
   const chosen=keys.filter(k=>Array.isArray(saved)&&saved.includes(k));
   return [read('activity-resource-bars',false)===true,chosen.length?chosen:keys];
 },[]);
 return <button onClick={()=>app.go('Resources')} className="panel monitorStrip" aria-label="View resources">
 {visible.map(k=><span key={k} style={{'--col':'var(--metric-'+k+')'}}><span className="flex"><I n={sensors[k][1]} s={16}/>{sensors[k][0]} <b>{percent(s.resourceSample?.[k])}</b></span>
 <Plot small values={s.resourceHistory.slice(-48).map(h=>h[k])} bars={bars}/><small>{secondary(k,s.resourceSample)}</small></span>)}</button>
}
function Today({app}){
 const s=app.state,today=dayKey(new Date()),todayRows=s.records.filter(r=>r.start?.startsWith(today));
 const days=s.stats?.days||[],sessions=todayRows.length;
 return <button className="panel today" onClick={()=>app.go('History')} aria-label="See today's activity"><span className="two"><small>Played today</small>
 <strong>{minutes(todayRows.reduce((n,r)=>n+(r.hours||0)*3600,0))}</strong><small>{sessions} {sessions===1?'session':'sessions'} · Last 7 days</small></span>
 <span className="weekbars">{days.map((v,i)=><span key={i} style={{height:Math.max(6,Math.round(v/Math.max(.001,...days)*100))+'%'}}/>)}</span><I n="ArrowUpRight"/></button>
}
export function StudioHome({app}){
 const s=app.state;
 const [{widgets,layouts},set]=useState(()=>{
   const data=read(layoutKey,{});
   return {widgets:valid(data.widgets)?data.widgets:defaultWidgets,layouts:Array.isArray(data.layouts)?data.layouts.filter(x=>typeof x?.name==='string'&&valid(x.widgets)):[]};
 });
 const save=(widgets,layouts)=>{set({widgets,layouts});try{localStorage.setItem(layoutKey,JSON.stringify({widgets,layouts}))}catch{app.toast('Layout could not be saved. Check local storage.')}};
 return <>
 <div className="pageHeading"><div className="flex"><h1>Studio</h1><button className="demo" title="Resource sampling interval" onClick={()=>app.go('Resources')}><I n="Gauge" s={14}/>{live&&!window.activityDemo?(s.running?s.paused?'Paused':'Playing':'Ready'):'Simulation'} · {s.resourceSeconds}s</button></div>
 <div className="flex"><B cls="flat" label="Edit layout" icon="PanelsTopLeft" onClick={()=>app.setState({studioLayout:true})}><span className="hideSmall">Edit layout</span></B>
 <B cls="secondary" icon="Sparkles" onClick={()=>app.setState({tool:'smart'})}>Smart rotation</B></div></div>
 <div className="studioGrid"><div className="tower"><Hero app={app}/>{widgets.map(name=>name==='Resources'?<MonitorStrip key={name} app={app}/>:name==='Notes'?<div key={name} className="panel inset"><div className="spread notesHeading"><h2>Notes</h2><B cls="flat link" onClick={()=>app.go('Notes')}>View all</B></div>{s.notes.slice(0,3).map(n=><button className="jump" key={n.id} onClick={()=>{
 const dirty=require('./studio-model').noteChanged(s.noteDraft,s.notes);
 app.go('Notes');
 if(dirty)app.toast('Save your current draft before opening another note.');
 else app.setState({openNote:n.id,noteDraft:{...n,linkedGame:s.noteLinks[n.id]||''}});
}}><I n="NotebookPen"/>{n.title||'Untitled'}</button>)}</div>:<Shelf key={name} name={name} app={app}/>)}</div>
 <aside className="tower rightColumn"><PlayQueue app={app}/><Today app={app}/></aside></div>
 {s.studioLayout&&<Layout widgets={widgets} layouts={layouts} save={save} close={()=>app.setState({studioLayout:false})}/>}</>
}
