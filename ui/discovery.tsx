import React,{useRef,useEffect,useMemo,useState} from 'react';
import {Button,Icon,Art,post,live} from './elements';
import {span,noteChanged} from './studio-model';
import {Modal,B} from './prototype';
import {hasPrototypeArt} from './covers';
import {emptyNote} from './workspace-model';
const key=g=>g.appId||g.id;
const whole=(n,lo,hi)=>Number.isInteger(+n)&&+n>=lo&&+n<=hi;
export function pack(app,op){
 const {theme,views,groups,aliases,preferred,librarySize,pinned,sidebarMini,noteLinks}=app.state;
 const library=JSON.stringify({theme,views,groups,aliases,preferred,librarySize,pinned,sidebarMini,noteLinks});
 if(JSON.stringify(library).length>250000)return app.toast('Too many collection entries for backup. Reduce the number of entries.');
 post(op,{library});
}
export function restoreLibrary(app,data){
 const x=JSON.parse(data),plain=o=>o&&typeof o==='object'&&!Array.isArray(o),words=v=>typeof v==='string',strings=a=>Array.isArray(a)&&a.every(words);
 const clean=o=>plain(o)&&Object.values(o).every(v=>v===null||['string','number','boolean'].includes(typeof v));
 if(!clean(x.theme)||!Array.isArray(x.views)||!x.views.every(v=>words(v.title)&&clean(v.filters))||!Array.isArray(x.groups)||!x.groups.every(g=>words(g.name)&&strings(g.ids))||!strings(x.pinned)||![x.aliases,x.preferred].every(o=>plain(o)&&Object.values(o).every(words)))throw Error('Invalid library data');
 const allowed=['search','filter','gameType','genreFilter','yearFilter','hideFailed','hideQueued','sortOrder','collection','sourceScope'];
 const subset=(o,keys)=>Object.fromEntries(Object.entries(o).filter(([k])=>keys.includes(k)));
 app.setState({views:x.views.map(v=>({title:v.title,filters:subset(v.filters,allowed)})),groups:x.groups,aliases:x.aliases,preferred:x.preferred,pinned:x.pinned,noteLinks:plain(x.noteLinks)&&Object.values(x.noteLinks).every(words)?x.noteLinks:{},sidebarMini:x.sidebarMini===true,
 librarySize:['Small','Medium','Large'].includes(x.librarySize)?x.librarySize:'Medium',theme:{...app.state.theme,...subset(x.theme,Object.keys(app.state.theme))},collection:'',noteDraft:emptyNote(),profileChoice:'',selected:[],checkpoint:null});
}
export function ActivityData({app}){
 const s=app.state,busy=!live||s.running||s.cleanupBlocked;
 return <section className="panel"><h2>Library & backup</h2><p className="section-copy">Review game rules, artwork and compatibility. Backups include app settings, queues, collections, favorites, saved notes and history. Cover files stay on this device.</p>
 <div className="new-actions"><Button icon="search" onClick={()=>app.setState({tool:'health'})}>Game health</Button><Button disabled={busy} onClick={()=>pack(app,'backup')}>Export JSON</Button><Button disabled={busy||noteChanged(s.noteDraft,s.notes)} onClick={()=>pack(app,'restoreBackup')}>Restore backup</Button></div>
 {busy&&<p className="footnote">Stop playback before transferring data.</p>}{noteChanged(s.noteDraft,s.notes)&&<p className="footnote">Save your note before restoring.</p>}</section>
}
function Dialog({app,title,children,footer}){
 const ref=useRef(),close=()=>app.setState({tool:null});
 useEffect(()=>{const el=ref.current,from=document.activeElement;el.showModal();return()=>{el.close();from?.focus?.()}},[]);
 return <dialog className="discovery" aria-label={title} ref={ref} onCancel={close}>
 <header><h2>{title}</h2><button className="icon-btn" aria-label={'Close '+title} onClick={close}><Icon name="close"/></button></header>
 <section>{children}</section>{footer&&<footer>{footer}</footer>}</dialog>
}
function Pick({title,value,values,set}){return <label className="field">{title}<select value={value} onChange={e=>set(e.target.value)}>{values.map(x=><option key={x}>{x}</option>)}</select></label>}
function Smart({app}){
 const s=app.state,[time,budget]=useState('90'),[count,n]=useState('3'),[from,source]=useState('All games'),[store,chooseStore]=useState('Any source'),[genre,choose]=useState('All genres'),[cool,cooldown]=useState('0'),[unit,units]=useState('Days'),[priority,order]=useState('Least played'),[seed,roll]=useState(0);
 const games=app.games();
 const pool=useMemo(()=>{
 const favorites=new Set(s.favorites),totals=new Map(),last=new Map(),cutoff=Date.now()-Number(cool)*(unit==='Hours'?1:24)*3600000;
 for(let r of s.records){const k=key(r);totals.set(k,(totals.get(k)||0)+(r.hours||0));last.set(k,Math.max(last.get(k)||0,Date.parse(r.ended||r.started||r.start.replace(' ','T'))||0))}
 const list=from==='Library results'?app.filtered():games;
 const group=s.groups.find(x=>'Collection · '+x.name===from);
 const members=group&&new Set(group.ids);
 const rows=app.unique(list.filter(g=>(!members||members.has(key(g)))&&(store==='Any source'||(store==='Steam')===!!g.steamId)&&g.status!=='Failed'&&g.safeRule!==false&&(from!=='Favorites'||favorites.has(g.id))&&(from!=='Installed'||g.installed)&&(genre==='All genres'||g.genre?.split(' · ').includes(genre))&&(!+cool||!last.has(key(g))||last.get(key(g))<cutoff)));
 for(let i=rows.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[rows[i],rows[j]]=[rows[j],rows[i]]}
 if(priority!=='Shuffle'){const map=priority==='Least played'?totals:last;rows.sort((a,b)=>(map.get(key(a))||0)-(map.get(key(b))||0))}
 return rows;
 },[from,genre,priority,cool,unit,seed,games,s.records,s.favorites,store,s.groups]);
 const good=whole(count,2,Math.min(12,pool.length))&&whole(time,+count,1440*count)&&whole(cool,0,36500)&&cool!=='',rows=pool.slice(0,Math.min(12,+count));
 const apply=()=>{if(!good)return;if(live){app.setState({queuePending:true});post('planGames',{revision:s.queueRevision,minutes:+time,ids:rows.map(g=>g.id)})}else app.setState({tool:null,page:'Rotation',queue:rows.map((g,i)=>({id:g.id,minutes:Math.floor(+time/count)+(i<time%count?1:0)}))})};
 const close=()=>app.setState({tool:null});
 return <Modal kind="planner" title="Smart rotation" close={close} foot={<>
  <B cls="flat" onClick={close}>Cancel</B>
  <B cls="primary" disabled={!good||s.running||s.cleanupBlocked||s.queuePending} onClick={apply}>{s.queue.length?'Replace queue':'Use rotation'}</B>
 </>}>
 <div className="duo">
  <label className="field">Available minutes<input data-initial type="number" min="2" value={time} onChange={e=>budget(e.target.value)}/></label>
  <label className="field">Games<input type="number" min="2" max="12" value={count} onChange={e=>n(e.target.value)}/></label>
  <Pick title="Choose from" values={['All games','Favorites','Installed','Library results',...s.groups.map(g=>'Collection · '+g.name)]} value={from} set={source}/>
  <Pick title="Priority" values={['Least played','Least recent','Shuffle']} value={priority} set={order}/>
  <Pick title="Genre" values={['All genres',...(app.genres||[])]} value={genre} set={choose}/>
  <Pick title="Source" values={['Any source','Steam','Other catalogue rules']} value={store} set={chooseStore}/>
  <label className="field">Avoid last<input type="number" min="0" value={cool} onChange={e=>cooldown(e.target.value)}/></label>
  <Pick title="Unit" values={['Days','Hours']} value={unit} set={units}/>
 </div>
 <div className="spread"><small>{pool.length.toLocaleString()} eligible · Failed games excluded</small>
 <B cls="secondary" icon="Dices" onClick={()=>{order('Shuffle');roll(seed+1)}}>Shuffle picks</B></div>
 {s.running&&<p className="warn">Stop playback before replacing the queue.</p>}
 <hr/>
 {!good?<p role="alert">Choose 2–12 eligible games, a nonnegative cooldown and 1–1,440 whole minutes per game. Broaden your filters if needed.</p>:<>
 <div className="spread"><b>{rows.length} games</b><b>{span(+time*60)}</b></div>
 {rows.map((g,i)=><div className="minirow" key={g.id}><span className="thumb"><Art id={g.id} illustrated={hasPrototypeArt(g)||!live}/></span><span>{g.name}</span>{span((Math.floor(+time/count)+(i<time%count?1:0))*60)}</div>)}
 {s.randomDurations&&<p>Applying this plan sets random durations to Manual to preserve the total.</p>}
 </>}
 </Modal>
}
function Health({app}){
 const games=app.games(),[category,set]=useState('Failed detection'),[q,input]=useState(''),[limit,more]=useState(40);
 const lookup=useMemo(()=>{let seen=new Set(),duplicates=new Set();for(const g of games){if(seen.has(key(g)))duplicates.add(key(g));seen.add(key(g))}
 return {'Failed detection':games.filter(g=>g.status==='Failed'),'Multiple rules':app.unique(games.filter(g=>duplicates.has(key(g)))),'Missing artwork':app.unique(games.filter(g=>g.artSource===false)),'Invalid paths':games.filter(g=>g.safeRule===false||!g.path)}},[games]);
 const list=lookup[category].filter(g=>g.name.toLowerCase().includes(q.toLowerCase()));
 return <Dialog app={app} title="Game health" footer={<><Button icon="refresh" disabled={!live} onClick={()=>{post('refresh');app.setState({tool:null})}}>Refresh catalogue</Button><Button kind="primary" onClick={()=>app.setState({tool:null})}>Done</Button></>}>
 <p>Based on catalogue paths, artwork sources and your own compatibility reports. Multiple rules share one Library card. Select a game to choose a rule, change its cover or record an observation.</p>
 <div className="health-tabs">{Object.entries(lookup).map(([label,items])=><button key={label} onClick={()=>{set(label);more(40)}} aria-pressed={category===label}>{label} · {items.length}</button>)}</div>
 <input type="search" aria-label="Search game health" placeholder="Search titles" value={q} onChange={e=>input(e.target.value)}/>
 {list.slice(0,limit).map(g=><button className="disco-row" key={g.id} onClick={()=>app.setState({detailId:g.id,tool:null})}><Art id={g.id} illustrated/><b>{g.name}<small>{g.path}</small></b><Icon name="right"/></button>)}
 {!list.length&&<p>No matches in this category.</p>}{list.length>limit&&<Button onClick={()=>more(limit+40)}>Show more</Button>}</Dialog>
}
function Collections({app}){
 const s=app.state,[name,set]=useState(''),[ask,confirm]=useState(null),ids=[...new Set((s.detailId?[s.detailId]:s.selected).map(app.appId))],groups=s.groups;
 const save=groups=>app.setState({groups,selected:[],tool:null});
 return <Dialog app={app} title="Collections" footer={<Button onClick={()=>app.setState({tool:null})}>Done</Button>}>
 <p>{ids.length?ids.length+' selected. Add these titles to a collection or remove existing members.':'Select cards to create a collection. Save filters to create a collection that updates automatically.'}</p>
 {ids.length>0&&<div className="new-actions"><input aria-label="Collection name" value={name} onChange={e=>set(e.target.value)} maxLength="42" placeholder="Collection name"/><Button kind="primary" disabled={!name.trim()||groups.some(x=>x.name.toLowerCase()===name.trim().toLowerCase())} onClick={()=>save([...groups,{name:name.trim(),ids}])}>Create</Button></div>}
 {groups.map(g=>{const remove=ids.every(id=>g.ids.includes(id));return <div className="disco-row" key={g.name}><b>{g.name}<small>{g.ids.length} games</small></b>
 {ids.length?<Button onClick={()=>save(groups.map(v=>v===g?{...g,ids:remove?g.ids.filter(id=>!ids.includes(id)):[...new Set([...g.ids,...ids])]}:v))}>{remove?'Remove':'Add'}</Button>:<Button onClick={()=>{app.go('Library');app.setState({tool:null,collection:g.name,search:'',filter:'All games',gameType:'All games',genreFilter:'All genres',yearFilter:'',hideFailed:false,hideQueued:false,sortOrder:'Name A–Z'})}}>Open</Button>}
 <Button onClick={()=>{if(ask!==g)return confirm(g);app.setState({collection:'',views:s.views.filter(v=>v.filters.collection!==g.name)});save(groups.filter(v=>v!==g))}}>{ask===g?'Confirm delete':'Delete'}</Button></div>})}
 {s.views.length>0&&<><h3>Saved searches</h3><div className="new-actions">{s.views.map(v=><Button key={v.title} onClick={()=>{app.go('Library');app.setState({...v.filters,tool:null})}}>{v.title}</Button>)}</div></>}
 </Dialog>
}
export function Tools({app}){
 const s=app.state;if(s.tool==='smart')return <Smart app={app}/>;if(s.tool==='health')return <Health app={app}/>;if(s.tool==='collections')return <Collections app={app}/>;
 if(s.tool==='recovery'&&s.checkpoint){let c=s.checkpoint;return <Dialog app={app} title="Interrupted session" footer={<><Button onClick={()=>post('checkpoint',{discard:true})}>Discard</Button><Button kind="primary" onClick={()=>post('checkpoint',{discard:false})}>Restore paused</Button></>}>
 <h3>{app.game(c.id).name}</h3><p>{c.timed?span(c.remaining)+' left in this rotation entry.':'Resume as a new solo segment.'} Review the game before pressing Resume. A changed queue or expired timer cannot be restored.</p></Dialog>}
 if(s.tool==='recap'&&s.recap){const r=s.recap;return <Dialog app={app} title="Session recap" footer={<><Button onClick={()=>{app.go('History');app.setState({tool:null})}}>View history</Button><Button kind="primary" onClick={()=>app.setState({tool:null})}>Done</Button></>}>
 <h2>{span(r.rows.reduce((n,g)=>n+(g.hours||0)*3600,0))}</h2><p>{new Set(r.rows.map(key)).size} games · {r.breaks} pauses · {r.finished?'Queue completed':r.timer?'Timer ended':'Stopped'}</p>
 {r.rows.map((g,i)=><div className="disco-row" key={i}><b>{g.name}<small>{g.result}</small></b><span>{span((g.hours||0)*3600)}</span></div>)}</Dialog>}
 return null
}
