import {hasPrototypeArt} from './covers';
import React,{useState,useEffect,useLayoutEffect,useRef,useMemo} from 'react';
import {Art,post,live} from './elements';
import {I,B,Modal} from './prototype';
import {rotationTime,span} from './studio-model';
import {normalize} from './fuzzy';
import {SavedViews} from './collection';

export const libraryDefaults={search:'',collection:'',gameType:'All games',filter:'All games',genreFilter:'All genres',yearFilter:'',hideFailed:false,hideQueued:false,sortOrder:'Most played'};
const tabs=['All games','Installed','Favorites','Recent'];
const sorts={'Most played':'Most played','Recent sessions':'Last played','Name A–Z':'Title A–Z',Newest:'Newest','Popular (Steam)':'Popular','Trending (Steam)':'Trending','Top sellers (Steam)':'Top sellers','Critic score':'Critic score'};
const ids=games=>games.map(g=>g.id);
const key=g=>g.appId||g.id;
const perGame=n=>Number.isInteger(+n)&&+n>=1&&+n<=1440;
const ago=g=>g.last==null?'Never':g.last===0?'Today':g.last===1?'Yesterday':g.last+'d ago';
function Cover({g}){return <Art id={g.id} illustrated={hasPrototypeArt(g)||g.artSource===false||!live} />}
function Thumb({g}){return <span className="thumb"><Cover g={g}/></span>}
function Minutes({value,change,label='Minutes per game',max=1440}){return <label className="number"><input type="number" aria-label={label} min="1" max={max} value={value} onChange={e=>change(e.target.value)} onBlur={()=>{if(!perGame(value)||+value>max)change(1)}}/><span>min</span></label>}
function useCards(app){
 const s=app.state;
 const history=useMemo(()=>{
   const rows=new Map();
   for(const r of s.records){
     const info=rows.get(key(r))||{hours:0,last:null};
     const day=Date.parse(String(r.start||r.started||'').slice(0,10)+'T00:00:00');
     if(Number.isFinite(day))info.last=Math.min(info.last??Infinity,Math.max(0,Math.round((new Date().setHours(0,0,0,0)-day)/86400000)));
     info.hours+=r.hours||0;
     rows.set(key(r),info);
   }
   return rows;
 },[s.records]);
 const favorites=new Set(s.favorites);
 return g=>{
   const stats=history.get(key(g));
   return {...g,genres:g.genre?.split(' · ')||[],studio:g.publisher,exe:g.path,sources:[g.steamId||g.installed?'Steam':'Catalogue'],
     favorite:favorites.has(g.id),hours:stats?.hours||0,last:stats?.last};
 };
}
const time=g=>g.hours?span(g.hours*3600):g.last==null?'Not played':'<1m';
export function Library({app,favorite}){
 const s=app.state, games=app.games(), list=app.filtered(favorite), card=useCards(app), queue=s.queue, sel=s.selected;
 const [menu,setMenu]=useState(''),[popup,setPopup]=useState(''),[history,setHistory]=useState([]),[drag,setDrag]=useState(null),[selecting,selectMode]=useState(false),[mins,setMins]=useState(s.defaultMinutes);
 const scroll=useRef(null),searchBox=useRef(null);
 const pickMode=selecting||sel.length>0, play=s.running||s.startPending||s.cleanupBlocked, view=s.view.toLowerCase(), density=['Small','Medium','Large'].indexOf(s.librarySize);
 const num=list.length, per=s.pageSize, pages=Math.max(1,Math.ceil(num/per)),current=Math.min(Math.max(0,s.pageIndex),pages-1),visible=list.slice(current*per,(current+1)*per);
 const spotlight=view==='grid'&&!pickMode&&s.search.trim().length>1&&current===0&&num>0&&num<=5;
 const near=useMemo(()=>spotlight&&num===1?app.unique(games.filter(x=>key(x)!==key(list[0])&&((x.genre||'').split(' · ').some(t=>t&&(list[0].genre||'').split(' · ').includes(t))||x.publisher&&x.publisher===list[0].publisher))).slice(0,6):[],[spotlight,list,games]);
 const v={query:s.search,tab:favorite?'Favorites':tabs.includes(s.filter)?s.filter:'All games',sort:sorts[s.sortOrder]||s.sortOrder};
 const listName=s.collection, scope=listName||v.tab;
 const chips=[['gameType',s.gameType!=='All games'&&s.gameType],['genreFilter',s.genreFilter!=='All genres'&&s.genreFilter],['yearFilter',s.yearFilter],['hideFailed',s.hideFailed&&'Hide failed'],['hideQueued',s.hideQueued&&'Hide queued'],['filter',!tabs.includes(s.filter)&&s.filter]].filter(([,v])=>v);
 const nfilter=chips.length, titleNow=s.search.trim()&&['Most played','Name A–Z'].includes(s.sortOrder)?'Best match':v.sort;
 const queued=new Map(queue.map((q,i)=>[app.appId(q.id),i])), selected=sel.filter(id=>!queued.has(app.appId(id)));
 const eligible=list.some(g=>!queued.has(key(g)));
 const jump=s.pageJump, setJump=pageJump=>app.setState({pageJump});
 const go=n=>{const i=Math.max(0,Math.min(n,pages-1));app.setState({pageIndex:i,pageJump:String(i+1)})};
 const game=app.game,compact=window.innerWidth<900;
 const flipMenu=name=>setMenu(m=>m===name?'':name);
 const close=()=>setPopup('');
 const open=(kind,options={})=>{
   setMenu('');
   if(kind==='queue')return app.go('Rotation');
   if(kind==='collection')return app.setState({tool:'collections',selected:options.ids||sel});
   if(kind==='status')return post('compat',{id:options.id});
   if(kind==='random'){
     app.setState({randomOpen:true,pinRoll:[],randomPreview:null,randomMinutes:s.defaultMinutes,randomCount:Math.max(1,Math.min(+s.randomCount||3,list.filter(g=>!queued.has(key(g))).length))},()=>app.randomize(list));
     return;
   }
   setPopup(kind);
 };
 const clearSelection=()=>{selectMode(false);app.setState({selected:[]})};
 const resetView=()=>{setMenu('');if(favorite)app.go('Library');app.setState(libraryDefaults)};
 const switchTab=tab=>{
   setMenu('');
   if(favorite)app.go('Library');
   app.setState({filter:tab,collection:'',gameType:tab==='Recent'&&s.gameType==='No sessions yet'?'All games':s.gameType,sortOrder:tab==='Recent'?'Recent sessions':s.filter==='Recent'?'Most played':s.sortOrder});
 };
 const typeQuery=search=>{setMenu('');app.setState({search})};
 const showDetails=g=>{
   const t=s.search.trim();if(t)setHistory(h=>[t,...h.filter(x=>x!==t)].slice(0,5));
   app.setState({detailId:g.id});
 };
 const toggle=id=>app.selectGame(id);
 const solo=g=>app.start(g.id),toggleFavorite=g=>app.fav(g.id);
 const toggleQueue=g=>{
   const index=queued.get(key(g));
   if(index===undefined)return app.add(g.id);
   if(index<=rotationTime(s).current)return app.toast('Only upcoming games can be removed here.');
   if(live)post('remove',{index,revision:s.queueRevision});
   else app.setState({queue:queue.filter((_,i)=>i!==index)});
 };
 const addQueue=([id])=>{if(app.known(id)&&!queued.has(app.appId(id)))app.add(id)};
 const setView=view=>app.setState({view:view==='grid'?'Grid':'List'});
 const setPer=pageSize=>app.setState({pageSize});
 const searchAll=()=>{resetView();typeQuery(s.search)};
 const totalFound=!!(s.search.trim()&&(nfilter||scope!=='All games'||!['Most played','Name A–Z'].includes(s.sortOrder)));
 useLayoutEffect(()=>{scroll.current?.scrollTo(0,0)},[list,current,per,view]);
 useEffect(()=>{if(!menu)return;const close=e=>{if(e.key==='Escape')setMenu('')};document.addEventListener('keydown',close);return()=>document.removeEventListener('keydown',close)},[menu]);
 const match=g=>s.search&&normalize(s.aliases[key(g)]||'').includes(normalize(s.search))?'Alias':normalize(g.name).includes(normalize(s.search))?'Title':normalize(g.path).includes(normalize(s.search))?'File':normalize(g.publisher).includes(normalize(s.search))?'Publisher':normalize(g.genre).includes(normalize(s.search))?'Genre':'Close match';
 return (
  <div className="newpane library-pane" >
    <div className="controls" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setMenu('')}}>
     <div className="heading">
      <div className="headingname"><h1>{favorite?'Favorites':'Library'}</h1><span className="count" aria-live="polite" title={num+' games shown'}>{num.toLocaleString()}</span></div>
      <div className="finder" data-menu="search">
       <I n="Search" s={19}/><input id="game-search" ref={searchBox} aria-label="Search games" placeholder={compact?"Search games or aliases":"Search games, genres, studios or aliases"} autoComplete="off" spellCheck={false}
         value={v.query} maxLength="160" onChange={e=>typeQuery(e.target.value)} onFocus={()=>{if(!v.query)setMenu('search')}} onClick={()=>{if(!v.query)setMenu('search')}}
         onKeyDown={e=>{if(e.key==='Enter'&&list.length){e.preventDefault();showDetails(list[0])}if(e.key==='ArrowDown'){e.preventDefault();if(menu==='search')document.querySelector('.suggestions button')?.focus();else scroll.current?.querySelector('.matchTitle,.openart,.listname')?.focus()}}}/>
       {v.query&&<B cls="flat" icon="X" label="Clear search" onClick={()=>{searchBox.current.focus();typeQuery('')}}/>}
       {menu==='search'&&!v.query&&<div className="menu suggestions">
         <div className="between"><strong>{history.length?'Recent searches':'Try a search'}</strong>{!!history.length&&<button onClick={()=>setHistory([])}>Clear</button>}</div>
         <div className="pills">{(history.length?history:[...new Set(games.slice(0,5).map(g=>g.name))]).map(t=><button key={t} onClick={()=>{typeQuery(t);searchBox.current.focus()}}>{t}</button>)}</div>
         <p>Try an abbreviation, a file name or a misspelled title. Enter opens the first match.</p>
        </div>}
      </div>
      <div className="right">
       <B icon="Plus" cls="secondary addGame" label="Add games" onClick={()=>open('import')}><span>Add games</span></B>
       <B icon={queue.length?'':'ListPlus'} label={'Queue, '+queue.length+' games'} cls={'queueButton '+(drag!==null?'dragging':'')} onClick={()=>open('queue')} onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect='copy'}} onDrop={e=>{e.preventDefault();const id=e.dataTransfer.getData('application/x-activity-game');if(id)addQueue([id]);setDrag(null)}}>
         {queue.length>0&&<span className="stack">{queue.slice(0,3).map(q=><Thumb key={q.id} g={game(q.id)}/>)}</span>}Queue <b>{queue.length}</b></B>
      </div>
     </div>
     <div className="toolbar">
      <div className="shelves" role="group" aria-label="Library sections">
       {tabs.map((tab,i)=><B key={tab} cls="shelf" aria-pressed={tab===scope} onClick={()=>switchTab(tab)}>{tab}</B>)}
       <div className="anchor" data-menu="cols"><B cls="shelf collections" aria-pressed={!!listName} aria-expanded={menu==='lists'} label="Collections" onClick={()=>flipMenu('lists')}><span>Collections</span><I n="ChevronDown" s={14}/></B>
        {menu==='lists'&&<div className="menu booklist">
          <strong>Collections</strong>
          {s.groups.map(g=><div className="colrow" key={g.name}><button onClick={()=>{resetView();app.setState({collection:g.name})}}><I n="Folder" s={16}/><span>{g.name}</span><small>{g.ids.length}</small></button></div>)}
          {s.views.map(v=><div className="colrow" key={v.title}><button onClick={()=>{resetView();app.setState({...v.filters})}}><I n="FolderSearch" s={16}/><span>{v.title}</span></button></div>)}
          <hr/><button onClick={()=>{setMenu('');app.setState({tool:'collections'})}}><I n="FolderPlus"/>Manage collections</button>

         </div>}
       </div>
      </div>
      <div className="tools">
        <B cls="texttool" label="Random selection" icon="Dices" s={18} disabled={!eligible} onClick={()=>open('random')}><span>Random</span></B>
        <B cls="texttool" label="Select games" icon="SquareCheckBig" aria-pressed={pickMode} onClick={()=>pickMode?clearSelection():selectMode(true)}><span>{pickMode?'Done':'Select'}</span></B>
        <span className="sep"/>
        <B cls="texttool filterbtn" label="Filters" icon="SlidersHorizontal" aria-pressed={!!nfilter} onClick={()=>open('filters')}><span>Filters</span>{nfilter>0&&<b>{nfilter}</b>}</B>
        <div className="anchor" data-menu="sort"><B cls="texttool sortbtn" icon="ArrowDownWideNarrow" label="Sort games" aria-expanded={menu==='sort'} onClick={()=>flipMenu('sort')}><span>{titleNow}</span><I n="ChevronDown" s={14}/></B>
        {menu==='sort'&&<div className="menu sortmenu"><strong>Sort by</strong>{Object.entries(sorts).map(([value,sort])=><button key={sort} aria-pressed={sort===titleNow} onClick={()=>{setMenu('');app.setState({sortOrder:value})}}>{sort}{sort===titleNow&&<I n="Check" s={15}/>}</button>)}</div>}
        </div>
        <div className="switchview">{['grid','list'].map((key,i)=><B key={key} aria-pressed={view===key} label={i?'List view':'Grid view'} icon={i?'List':'LayoutGrid'} s={17} onClick={()=>{setView(key);scroll.current.scrollTo(0,0)}}/>)}</div>
      </div>
     </div>
     {(nfilter>0||!!listName||!!v.query.trim()||v.tab==='Recent')&&<div className="criteria">
        {listName&&<B cls="chip" onClick={()=>app.setState({collection:''})}><I n="Folder" s={14}/>{listName}<I n="X" s={13}/></B>}
        {v.tab==='Recent'&&<span className="hint">Last 30 days</span>}
        {chips.map(([k,t])=><B cls="chip" key={k} label={'Remove '+t} onClick={()=>app.setState({[k]:libraryDefaults[k]})}>{t}<I n="X" s={13}/></B>)}
        {v.query.trim()&&<span className="searchStatus">{num} {num===1?'result':'results'}{!spotlight&&num>0&&match(list[0])==='Close match'?' · Similar spelling':''}</span>}
        {(nfilter>0||!!listName||v.tab!=='All games')&&<B cls="flat" onClick={resetView}>Clear all</B>}
        {num>0&&(nfilter>0||v.query.trim())&&<B cls="flat saveSearch" icon="BookmarkPlus" s={15} onClick={()=>open('filters')}>Save search</B>}
     </div>}
    </div>
    <div ref={scroll} className={'scroll '+(pickMode||play?'raised':'')} onScroll={()=>{if(menu)setMenu('')}} onClick={()=>setMenu('')}>
      {num>0?<>{spotlight&&<Spotlight {...{g:card(list[0]),match:match(list[0]),showDetails,solo,play,queued:queued.has(key(list[0])),toggleQueue,favorite:toggleFavorite}}/>}
      {spotlight&&num>1&&<h3 className="other">More matches</h3>}
      {spotlight&&near.length>0&&<h3 className="other">Similar games <span>Outside these results</span></h3>}
      <section aria-label={spotlight&&num===1?"Similar games":"Games"} className={'games '+view+' size'+density}>
        {view==='list'&&<div className="line rowheader"><span>Game</span><span>Source</span><span>Playtime</span><span>Last played</span><span>Compatibility</span><span>Actions</span></div>}
        {(spotlight?(num===1?near:visible.slice(1)):visible).map(g=><Tile key={g.id} {...{g:card(g),view,pickMode,queued:queued.has(key(g)),selected:sel.includes(g.id),toggle,toggleQueue,favorite:toggleFavorite,showDetails,solo,play,setDrag,open,v,match:s.search&&!(spotlight&&num===1)?match(g):null}}/>)}
       </section>
       {(num>0)&&<div className="pagination"><span>{current*per+1}–{Math.min((current+1)*per,num)} of {num}</span>
        {<div><B label="First" icon="ChevronFirst" disabled={!current} cls="flat" onClick={()=>go(0)}/><B label="Previous page" disabled={!current} icon="ChevronLeft" cls="secondary" onClick={()=>go(current-1)}/>
         <label>Page <input aria-label="Go to page" inputMode="numeric" value={jump} onChange={e=>setJump(e.target.value.replace(/[^0-9]/g,''))} onFocus={e=>e.target.select()} onBlur={()=>{go(+jump-1);setJump(String(Math.max(1,Math.min(pages,+jump))))}} onKeyDown={e=>{if(e.key==='Enter')e.target.blur()}}/> of {pages}</label>
         <B label="Next page" disabled={current===pages-1} icon="ChevronRight" cls="secondary" onClick={()=>go(current+1)}/><B label="Last" icon="ChevronLast" disabled={current===pages-1} cls="flat" onClick={()=>go(pages-1)}/></div>}
        <select aria-label="Games per page" value={per} onChange={e=>{setPer(+e.target.value);go(0)}}>{[12,24,48,72,96,120,240].map(n=><option key={n} value={n}>{n} per page</option>)}</select>
       </div>}</>:<div className="empty"><I n="SearchX" s={32}/><h2>{v.query?'No matches here':'No games in this view'}</h2>
        <p>{totalFound?'Try your search outside these filters.':v.query?'Try a shorter title, an alias or a studio name.':listName?'Select games in All games and add them to this collection.':'Change your filters to see more games.'}</p>
        <div>{totalFound>0&&<B cls="primary" onClick={searchAll}>Search all games</B>}<B cls="secondary" onClick={resetView}>Show all games</B><B cls="flat" icon="Plus" onClick={()=>open('import',{seed:v.query})}>Add a game</B></div></div>}
    </div>
    {pickMode?<div className="floating bar">
     <B icon="X" cls="flat" label="Exit selection" onClick={clearSelection}/><b>{sel.length} selected</b>
     <B cls="flat" disabled={!num} onClick={()=>app.setState({selected:[...new Set([...sel,...ids(visible)])]})}>Select page</B>
     <B cls="flat" disabled={!num} onClick={()=>num>1000?app.toast('Narrow filters to 1000 titles or fewer.'):app.setState({selected:ids(list)})}>Select filtered</B>
     <span className="sep"/><B icon="FolderPlus" cls="secondary" disabled={!sel.length} label="Collect" onClick={()=>{selectMode(false);open('collection',{ids:sel})}}><span>Collection</span></B>
     <Minutes value={mins} change={setMins}/><B cls="primary" icon="ListPlus" label={'Add selected ('+sel.length+')'} disabled={s.queuePending||!selected.length||!perGame(mins)} onClick={()=>{app.bulkAdd(selected,+mins);selectMode(false)}}>{sel.length&&!selected.length?'Already queued':'Queue'+(selected.length?' '+selected.length:'')}</B>
    </div>:null}
   {popup==='import'&&<ImportGames app={app} close={close} />}
   {popup==='filters'&&<Filters app={app} close={close} num={num}/>}
   {s.randomOpen&&<RandomGames app={app} list={list}/>}
  </div>);
}
function Spotlight({g,match,showDetails,solo,play,queued,toggleQueue,favorite}){
 const title=match==='Close match'?'Closest spelling':match==='Title'?'Title match':match==='File'?'Game file match':match+' match';
 return <section className="matchCard" aria-label="Top result">
    <div className="matchGlow"><Cover g={g}/></div>
    <button className="matchArt" draggable={!queued} onDragStart={e=>{e.dataTransfer.setData("application/x-activity-game",g.id)}} aria-label={'Details for '+g.name} onClick={()=>showDetails(g)}><Cover g={g}/></button>
    <div className="matchBody">
      <span className="label">{title}</span>
      <button className="matchTitle" onClick={()=>showDetails(g)}>{g.name}<I n="ChevronRight" s={21}/></button>
      <p>{[g.genres[0],g.year,g.studio,g.installed?'Installed':null].filter(Boolean).join('  ·  ')}</p>
      <div className="matchButtons">
      <B cls="primary" solid icon="Play" label={'Start solo · '+g.name} disabled={!!play} onClick={()=>solo(g)}>Play</B>
      <B cls="secondary" label={(queued?'Remove from queue · ':'Add to queue · ')+g.name} icon={queued?'Check':'Plus'} onClick={()=>toggleQueue(g)}>{queued?'Queued':'Add to queue'}</B>
      <B cls={'secondary '+(g.favorite?'hearted':'')} solid={g.favorite} icon="Heart" label={(g.favorite?'Unfavorite ':'Favorite ')+g.name} onClick={()=>favorite(g)}/>
      </div>
    </div>
    <div className="matchExtra"><div><span>Playtime</span><b>{time(g)}</b></div><div><span>Last played</span><b>{ago(g)}</b></div><div><span>Sources</span><b>{g.sources.join(' · ')}</b></div></div>
 </section>
}
function Tile({g,view,pickMode,queued,selected,toggle,toggleQueue,favorite,showDetails,solo,play,setDrag,open,v,match}){
 const choose=()=>pickMode?toggle(g.id):showDetails(g),isList=view==='list';
 const fav=<B cls={'love '+(g.favorite?'hearted':'')} solid={g.favorite} icon="Heart" label={(g.favorite?'Unfavorite ':'Favorite ')+g.name} aria-pressed={g.favorite} onClick={()=>favorite(g)} s={16}/>;
 const add=<B icon={queued?'Check':'Plus'} cls={'quick '+(queued?'queued':'')} label={(queued?'Remove from queue · ':'Add to queue · ')+g.name} aria-pressed={queued} onClick={()=>toggleQueue(g)} s={17}/>;
 const launch=<B icon="Play" cls="launch" solid label={'Start solo · '+g.name} disabled={!!play} onClick={()=>solo(g)} s={15}>{!isList&&'Play'}</B>;
 const title=(pickMode?'Select ':'Details for ')+g.name;
 const check=<span className={'mark '+(selected?'selected':'')}>{selected&&<I n="Check" s={17}/>}</span>;
 const sub=v.query&&match&&match!=='Title'?({Alias:'Alias match',File:g.exe,Source:g.sources.find(s=>normalize(s).includes(normalize(v.query)))||'Source match',Publisher:g.studio,Initials:'Initials match',Genre:g.genres.find(t=>normalize(t).includes(normalize(v.query)))||g.genres[0]})[match]||match:
 v.sort==='Last played'?ago(g):v.sort==='Newest'?g.year||'Year unknown':v.sort==='Popular'?g.rank?'#'+g.rank:'Unranked':v.sort==='Trending'?Number.isFinite(g.trend)?(g.trend>0?'+':'')+g.trend+' places':'Unranked':time(g);
 const meta=<span className="meta">{g.genres[0]&&g.genres[0]!==sub&&<>{g.genres[0]}<i>·</i></>}{sub}</span>;
 const drag={draggable:!pickMode&&!queued,onDragStart:e=>{e.dataTransfer.setData('application/x-activity-game',g.id);e.dataTransfer.effectAllowed='copy';setDrag(g.id)},onDragEnd:()=>setDrag(null)};
 return isList?<article className={'line '+(selected?'picked':'')} >
  <button {...drag} className="listname" aria-label={title} aria-pressed={pickMode?selected:undefined} onClick={choose}>{pickMode&&check}<Thumb g={g}/><span><strong>{g.name}</strong><small>{g.genres[0]}{g.year?' · '+g.year:''}</small></span></button>
  <span title={g.sources.join(', ')}>{g.sources[0]}{g.sources.length>1&&<small> +{g.sources.length-1}</small>}</span>
  <span>{time(g)}</span><span>{ago(g)}</span>
  <button className={'verification '+g.status} aria-label={'Edit compatibility · '+g.name} disabled={!live} onClick={()=>open('status',{id:g.id})}><i/>{g.status}<I n="ChevronDown" s={13}/></button>
  <span className="lineactions">{!pickMode&&<>{fav}{add}{launch}</>}{pickMode&&<B cls="flat" onClick={()=>toggle(g.id)}>{selected?'Deselect':'Select'}</B>}</span>
 </article>:<article className={'tile '+(selected?'picked':'')} >
  <div className="cover">
    <button {...drag} className="openart" aria-label={title} aria-pressed={pickMode?selected:undefined} onClick={choose}><Cover g={g}/></button>
    {pickMode?check:<>{fav}{launch}<B cls="more" icon="FolderPlus" label={'Collect · '+g.name} onClick={()=>open('collection',{ids:[g.id]})}/></>}
  </div>
  <div className="caption"><button className="caplink" tabIndex={-1} onClick={choose} title={g.name}><strong>{g.name}</strong>{meta}</button>{!pickMode&&add}</div>
 </article>
}
function Filters({app,close,num}){
 const s=app.state;
 const field=(title,k,values)=><label className="field">{title}<select value={s[k]} aria-label={title} onChange={e=>app.setState({[k]:e.target.value,...(k==='filter'&&e.target.value==='Failed'?{hideFailed:false}:{})})}>{values.map(v=><option key={v}>{v}</option>)}</select></label>;
 return <Modal kind="filters" title="Filters" close={close} foot={<><B cls="flat" label="Reset" onClick={()=>app.setState(libraryDefaults)}>Reset filters</B><B cls="primary" onClick={close}>Show {num.toLocaleString()} {num===1?'game':'games'}</B></>}>
  <h3>Game details</h3>
  <div className="fields">
   {field('Genre','genreFilter',['All genres','Uncategorized',...(app.genres||[])])}
   {field('Game type','gameType',['All games','Free to play','Single-player','Multiplayer','Installed (Steam)','No sessions yet'])}
   <label className="field">Release year<input type="number" min="1970" max="2100" aria-label="Release year" placeholder="Any year" value={s.yearFilter} onChange={e=>app.setState({yearFilter:e.target.value})}/></label>
   {field('Cover size','librarySize',['Small','Medium','Large'])}
  </div>
  <hr/><h3>Activity</h3>
  <div className="fields">
   {field('Compatibility or shelf','filter',[...tabs,'Confirmed','Untested','Failed'])}
   <label className="field">Queue<select value={s.hideQueued?'hide':'all'} onChange={e=>app.setState({hideQueued:e.target.value==='hide'})}><option value="all">Any</option><option value="hide">Not in queue</option></select></label>
  </div>
  <label className="linefield"><span>Hide failed</span><input type="checkbox" checked={s.hideFailed} onChange={e=>app.setState({hideFailed:e.target.checked,filter:s.filter==='Failed'?'All games':s.filter})}/></label>
  <p>Compatibility reflects your own observations. Installed games have a local Steam manifest.</p>
  <h3>Saved searches</h3><SavedViews app={app}/>
  {!num&&<p className="warn">No matches in this view. Clear a filter or reset the selection.</p>}
 </Modal>
}
function ImportGames({app,close}){
 const s=app.state,[text,setText]=useState('');
 const lookup=useMemo(()=>{
   const byTitle=new Map();
   for(const g of app.games()){
     for(const title of [g.name,...(s.aliases[key(g)]||'').split(','),...(String(g.aliases||'')).split(',')]){
       const name=normalize(title);
       if(name&&(!byTitle.has(name)||s.preferred[key(g)]===g.id))byTitle.set(name,g);
     }
   }
   return byTitle;
 },[app.games(),s.aliases,s.preferred]);
 const lines=[...new Set(text.split('\n').map(normalize).filter(Boolean))];
 const matched=app.unique(lines.map(t=>lookup.get(t)).filter(Boolean));
 const missing=lines.filter(t=>!lookup.has(t));
 return <Modal kind="import" title="Add games" close={close} foot={<><B cls="flat" onClick={close}>Cancel</B><B cls="primary" disabled={!matched.length||matched.length>1000} onClick={()=>{app.go('Library');app.setState({...libraryDefaults,selected:ids(matched)});close()}}>Select {matched.length} games</B></>}>
  <p>Paste one title or alias per line to select matching games for a collection or queue.</p>
  <textarea className="widein" data-initial aria-label="Game titles" rows={5} maxLength={30000} value={text} onChange={e=>setText(e.target.value)} placeholder="One title per line"/>
  {missing.length>0&&<p className="warn">{missing.length} unmatched · {missing.slice(0,4).join(', ')}</p>}
  {matched.length>1000&&<p className="warn">Select up to 1,000 games.</p>}
  <hr/><h3>Library</h3>
  <div className="pills">
   <B icon="RefreshCw" disabled={!live} onClick={()=>post('refresh')}>Refresh library</B>
   <B icon="SearchCheck" onClick={()=>{close();app.setState({tool:'health'})}}>Game health</B>
   <B icon="Shuffle" onClick={()=>{close();app.setState({mixOpen:true})}}>Quick mix</B>
  </div>
  {live&&<><hr/><h3>Steam tools</h3><p>{s.metadataStatus||'Metadata not refreshed'} · Unknown titles remain uncategorized.</p>
   <div className="pills">
    <B disabled={s.metadataBusy} onClick={()=>post('metadata')}>Load next metadata batch</B>
    {s.metadataBusy?<B onClick={()=>post('stopMetadata')}>Stop indexing</B>:<B onClick={()=>post('indexMetadata')}>Index Steam metadata</B>}
    <B onClick={()=>post('charts')}>Refresh charts</B>
    <B onClick={()=>post('installed')}>Scan Steam library</B>
   </div></>}
 </Modal>
}
function RandomGames({app,list}){
 const s=app.state,roll=s.randomPreview||[], n=s.randomCount,m=s.randomMinutes,locked=s.pinRoll;
 const queue=new Set(s.queue.map(q=>app.appId(q.id)));
 const max=Math.min(1000,list.filter(g=>!queue.has(key(g))).length);
 const countOK=Number.isInteger(+n)&&+n>=Math.max(1,locked.length)&&+n<=max;
 const close=()=>app.setState({randomOpen:false,randomPreview:null});
 return <Modal kind="random" title="Random selection" close={close} foot={<><B cls="flat" onClick={close}>Cancel</B>
  <B cls="primary" icon="ListPlus" disabled={s.queuePending||!roll.length||!countOK||!perGame(m)} label={'Add '+roll.length+' games'} onClick={()=>app.bulkAdd(roll,+m)}>Queue {roll.length} {roll.length===1?'game':'games'}</B></>}>
  <p>Pick from {max} matching games outside your queue. Pin a game to keep it on the next roll.</p>
  <div className="duo">
   <label className="field">Games<input type="number" aria-label="Random game count" min={Math.max(1,locked.length)} max={max} value={n} onChange={e=>{const value=e.target.value;app.setState({randomCount:value,randomPreview:null},()=>{if(Number.isInteger(+value)&&+value>=Math.max(1,locked.length)&&+value<=max)app.randomize(list)})}}/></label>
   <label className="field">Minutes each<input type="number" min="1" max="1440" aria-label="Random game duration" value={m} onChange={e=>app.setState({randomMinutes:e.target.value})}/></label>
  </div>
  {(!countOK||!perGame(m))&&<p className="warn">Choose {Math.max(1,locked.length)}–{max} games and 1–1,440 whole minutes each.</p>}
  <div className="between reroll"><b>{perGame(m)&&countOK?span(roll.length*m*60)+' total':''}</b><B cls="secondary" icon="Dices" label="Preview selection" disabled={!countOK||n<=locked.length} onClick={()=>app.randomize(list)}>Reroll</B></div>
  <div className="roll-results">{roll.map(id=>{const g=app.game(id);return <div className="minirow" key={id}><Thumb g={g}/><span><b>{g.name}</b><small>{g.genre}</small></span>
   <B cls="flat" icon="Pin" aria-pressed={locked.includes(id)} label={'Pin '+g.name} onClick={()=>app.setState({pinRoll:locked.includes(id)?locked.filter(i=>i!==id):[...locked,id]})}/>
   <B cls="flat" icon="X" label={'Exclude '+g.name} onClick={()=>app.setState({pinRoll:locked.filter(i=>i!==id),randomPreview:roll.filter(i=>i!==id)})}/></div>})}</div>
 </Modal>
}

export function LibraryDetail({app,game}){
 const s=app.state,g=useCards(app)(game),gameKey=key(g);
 const rules=useMemo(()=>app.games().filter(x=>key(x)===gameKey),[app.games(),gameKey]);
 const related=useMemo(()=>app.unique(app.games().filter(x=>key(x)!==gameKey&&g.genres.some(t=>(x.genre||'').split(' · ').includes(t)))).slice(0,3),[app.games(),gameKey,g.genre]);
 const close=()=>app.setState({detailId:null});
 const queued=s.queue.findIndex(x=>app.appId(x.id)===gameKey);
 const protectedEntry=queued>=0&&queued<=rotationTime(s).current;
 const note=()=>{
   const dirty=require('./studio-model').noteChanged(s.noteDraft,s.notes);
   app.go('Notes');
   if(dirty)app.toast('Save your existing draft before starting another note.');
   else app.setState({noteDraft:{...require('./workspace-model').emptyNote(),linkedGame:g.id,title:g.name.slice(0,120)}});
 };
 const toggle=()=>{
   if(queued<0)return app.add(g.id);
   if(protectedEntry)return;
   if(live)post('remove',{index:queued,revision:s.queueRevision});
   else app.setState({queue:s.queue.filter((_,i)=>i!==queued)});
 };
 return <Modal kind="details" title="Game details" close={close} foot={<>
  <B cls="secondary" icon={queued>=0?'Check':'ListPlus'} disabled={protectedEntry||s.queuePending} onClick={toggle}>{protectedEntry?'In this session':queued>=0?'Remove from queue':'Add to queue'}</B>
  <B cls="primary" icon="Play" solid disabled={s.startPending||s.running||s.cleanupBlocked} onClick={()=>{close();app.start(g.id)}}>Start solo</B>
 </>}>
  <div className="feature"><Cover g={g}/>
   <div className="artEdit"><B cls="glass" icon="Images" s={15} onClick={()=>app.setState({coverId:g.id})}>Change cover</B></div>
   <B label="Favorite game" solid={g.favorite} aria-pressed={g.favorite} cls={'love '+(g.favorite?'hearted':'')} icon="Heart" onClick={()=>app.fav(g.id)}/>
  </div>
  <h2 className="gameTitle">{g.name}</h2><p>{[g.studio,g.year,...g.genres].filter(Boolean).join(' · ')}</p>
  <div className="stats"><span>Playtime<b>{time(g)}</b></span><span>Last played<b>{ago(g)}</b></span><span>Availability<b>{g.installed?'Installed':'Catalogue'}</b></span></div>
  <div className="between"><h3>Game sources</h3><B icon="FolderPlus" cls="flat" onClick={()=>app.setState({tool:'collections'})}>Collect</B></div>
  <div className="pills">{rules.map(rule=><button key={rule.id} title={rule.path} aria-pressed={rule.id===g.id} onClick={()=>app.setState({preferred:{...s.preferred,[gameKey]:rule.id},detailId:rule.id})}>{rule.id===g.id&&<I n="Check" s={13}/>}{rules.length>1?rule.path:g.sources[0]}</button>)}</div>
  <div className="linefield"><span>Game notes</span><B cls="flat" icon="NotebookPen" onClick={note}>New note</B></div>
  <div className="linefield"><span>Game file</span><code>{g.path}</code></div>
  <div className="linefield"><span>Compatibility</span><B cls="secondary" icon="Check" disabled={!live} onClick={()=>post('compat',{id:g.id})}>{g.status}</B></div>
  <label className="linefield"><span>Search aliases</span><input aria-label="Search aliases" maxLength={150} placeholder="Separate with commas" value={s.aliases[gameKey]||''} onChange={e=>app.setState({aliases:{...s.aliases,[gameKey]:e.target.value}})}/></label>
  <div className="linefield"><span>Application</span><code>{gameKey}</code></div>
  {g.steamId&&<div className="linefield"><span>Steam ID</span><code>{g.steamId}</code></div>}
  {!!g.rank&&<div className="linefield"><span>Steam chart</span><b>#{g.rank}</b></div>}
  {!!g.critic&&<div className="linefield"><span>Critic score</span><b>{g.critic} / 100</b></div>}
  {!!related.length&&<><h3 className="related">Similar games</h3>{related.map(r=><button className="similar" key={r.id} onClick={()=>app.setState({detailId:r.id})}><Thumb g={r}/><span>{r.name}</span><I n="ChevronRight" s={15}/></button>)}</>}
 </Modal>
}
