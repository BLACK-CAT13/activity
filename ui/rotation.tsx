import React, { useState } from 'react';
import { Art, Icon, live, post } from './elements';
import { I, Modal } from './prototype';
import { coverIndex, hasPrototypeArt } from './covers';
import { Minutes, Budget } from './sessions';
import { Ribbon } from './planner';
import { rotationTime, span } from './studio-model';
import { QueueOptions } from './queue-options';
import { SavedQueues } from './workspace-tools';
import { fuzzyScore } from './fuzzy';

function Batch({app,available,current,expanded}) {
  const s=app.state;
  const apply=()=>{
    const ids=s.queueSelected, minutes=Number(s.bulkMinutes);
    if(live)post('bulkDuration',{ids,minutes});
    else app.setState({queue:s.queue.map(x=>ids.includes(x.id)?{...x,minutes}:x)});
    app.setState({queueSelected:[]});
  };
  return <div className="flex wrap queue-batch">
    {expanded&&<>
      <button className="btn secondary" onClick={()=>app.setState({mixOpen:true})}><I n="Dices"/>Quick mix</button>
      {s.queue.length-current-1>=2&&<button className="btn secondary"
        onClick={()=>live?post('shuffle'):app.setState({queue:s.queue.slice().reverse()})}><Icon name="shuffle" size={16}/>Shuffle upcoming</button>}
      {s.queue.length>1&&<input type="search" aria-label="Search queue" placeholder="Search queue"
        value={s.queueSearch} onChange={e=>app.setState({queueSearch:e.target.value})}/>}
    </>}
    {s.queue.length>1&&<button className="btn flat" disabled={!available.length} onClick={()=>app.setState({queueSelected:available})}>
      {s.queueSearch?'Select matches':'Select all'}
    </button>}
    {!!s.queueSelected.length&&<>
      <button className="btn flat" onClick={()=>app.setState({queueSelected:[]})}>Deselect</button>
      <input className="int" aria-label="Bulk minutes" type="number" min="1" max="1440"
        value={s.bulkMinutes} onChange={e=>app.setState({bulkMinutes:e.target.value})}/>
      <button className="btn secondary"
        disabled={s.queuePending||!Number.isInteger(+s.bulkMinutes)||+s.bulkMinutes<1||+s.bulkMinutes>1440}
        onClick={apply}>Set duration ({s.queueSelected.length})</button>
    </>}
  </div>;
}

function QueueEntry({app,item,index,current,drag,setDrag}) {
  const s=app.state, g=app.game(item.id), fixed=index<=current, active=index===current;
  const move=to=>{if(!fixed&&to>current)app.reorder(index,to)};
  const select=()=>app.setState(v=>({queueSelected:v.queueSelected.includes(item.id)
    ?v.queueSelected.filter(id=>id!==item.id):[...v.queueSelected,item.id]}));
  const lock=()=>live?post('durationLock',{index,revision:s.queueRevision,value:!item.locked}):
    app.setState({queue:s.queue.map((x,i)=>i===index?{...x,locked:!item.locked}:x),
      queueSelected:s.queueSelected.filter(id=>id!==item.id)});
  const remove=()=>live?post('remove',{index,revision:s.queueRevision}):
    app.setState({queue:s.queue.filter((_,i)=>i!==index),queueSelected:s.queueSelected.filter(id=>id!==item.id)});
  const subtitle=active?'Now playing':fixed?'Played':item.locked?'Locked':g.genre?.split(' · ')[0]||'Default';
  return <div className={'entry '+(active?'live':fixed?'done':'')+(drag?.index===index?' faded':'')}
    draggable={!fixed&&s.queue.length>1&&!s.queueSearch&&!s.queuePending}
    onDragStart={e=>{setDrag({index,revision:s.queueRevision});e.dataTransfer.setData('text/plain',String(index))}}
    onDragEnd={()=>setDrag(null)}
    onDragOver={e=>{if(drag&&!fixed)e.preventDefault()}}
    onDrop={e=>{
      e.preventDefault();
      if(drag&&drag.revision===s.queueRevision&&!fixed&&drag.index>current)app.reorder(drag.index,index);
      setDrag(null);
    }}>
    <span className="grip" title={fixed?subtitle:s.queueSearch?'Clear search to drag':'Drag to reorder'}>
      <I n={fixed?(active?'AudioLines':'Check'):'GripVertical'} s={16}/>
    </span>
    <input type="checkbox" checked={s.queueSelected.includes(item.id)} aria-label={'Select '+g.name+' in queue'}
      onChange={select} disabled={fixed||item.locked||s.queue.length<2}/>
    <button className="flex ename" title={g.name} onClick={()=>app.setState({detailId:item.id})}>
      <span className="thumb"><Art id={item.id} illustrated={hasPrototypeArt(g)||g.artSource===false||!live}/></span>
      <span className="two"><b>{g.name}</b><small>{subtitle}</small></span>
    </button>
    {index>current+1&&<button className="btn icon flat next-action" aria-label={'Move '+g.name+' to next'}
      title="Play next" onClick={()=>move(current+1)}><Icon name="pin" size={15}/></button>}
    <Minutes className="minute-input int" label={'Minutes for '+g.name} value={item.minutes}
      disabled={item.locked||index<current||s.queuePending} onCommit={v=>app.setMinutes(index,v)}/>
    <small>min</small>
    <button className="btn icon flat duration-lock" aria-pressed={!!item.locked}
      aria-label={(item.locked?'Unlock ':'Lock ')+g.name+' duration'} disabled={index<current||s.queuePending}
      title={item.locked?'Unlock duration':'Lock duration'} onClick={lock}>
      <I n={item.locked?'Lock':'LockOpen'}/>
    </button>
    <div className="arrows">
      {[-1,1].map(d=><button key={d} className="btn icon flat" aria-label={'Move '+g.name+(d<0?' up':' down')}
        disabled={fixed||index+d<=current||index+d>=s.queue.length||s.queuePending} onClick={()=>move(index+d)}>
        <I n={d<0?'ChevronUp':'ChevronDown'} s={15}/>
      </button>)}
    </div>
    <button className="btn icon flat" aria-label={'Remove '+g.name} title={active?'Remove and stop rotation':'Remove'}
      disabled={s.queuePending} onClick={remove}><I n="X"/></button>
  </div>;
}

// Keep the compact strip for normal editing. The full ribbon still supports
// precise mouse and keyboard trimming, zooming and drag-and-drop.
const tones=['#ff772e','#fac24d','#ff5367','#89cc61','#72ccff','#da593d','#5da3ff','#ffab4d','#c7a870','#de624a','#eece59','#a6d46a','#d6e1e4','#a4ec87','#ffc928','#98a4ff','#a9bbce','#f3954b','#d7a662','#8cb1dd','#9ecbf3','#fd383b','#f3e21c','#4fdde0','#49cefc','#ffe783','#f54c5d','#bfbfbb','#f44858','#91bffa','#d5bb85','#ffa852'];
function Strip({app,toggle,expanded}) {
  const q=app.state.queue;
  return <button className="timeline" aria-expanded={expanded} aria-label={expanded?'Hide timeline editor':'Show timeline editor'} onClick={toggle}>
    {q.map((item,index)=>{
      const n=coverIndex(item.id);
      const tone=tones[Number.isInteger(n)&&n>=0?n%tones.length:index%tones.length];
      const duration=span(item.minutes*60);
      return <div key={item.id} style={{flex:item.minutes,'--tone':tone}}
        title={app.game(item.id).name+' · '+duration+' · Click to edit timeline'}>{duration}</div>;
    })}
  </button>;
}

export function Rotation({app}) {
  const s=app.state, q=s.queue, {current,total,rest}=rotationTime(s);
  const [drag,setDrag]=useState(null), [expanded,setExpanded]=useState(!!s.queueSearch);
  const [dialog,setDialog]=useState(null);
  const toggle=()=>{
    if(expanded)app.setState({queueSearch:''});
    setExpanded(!expanded);
  };
  const profiles=name=>{
    app.setState({profileChoice:name,toast:'',profileConfirm:null,profileName:'',profileRename:false});
    setDialog('profile');
  };
  const close=()=>{
    if(s.profilePending)return;
    if(dialog==='profile')app.setState({profileConfirm:null,profileName:'',profileRename:false});
    setDialog(null);
  };
  const entries=q.map((item,index)=>({item,index})).filter(({item})=>!s.queueSearch||fuzzyScore(app.game(item.id),s.queueSearch));
  const available=entries.filter(({item,index})=>index>current&&!item.locked).map(({item})=>item.id);
  const lockStart=s.startPending||s.cleanupBlocked||s.queuePending;
  const end=rest&&!s.paused&&!(!s.rotation&&(s.randomDurations||s.running))?
    (s.rotation?'Cycle ends ':'If started now, ends ')+new Date(Date.now()+rest*1000).toLocaleString():undefined;
  return <>
    <div className="pageHeading">
      <div className="flex"><h1>Rotation</h1><span className="count" title={end}>{q.length} · {span(total)}</span></div>
      <div className="flex">
        <button className="btn secondary" onClick={()=>app.setState({tool:'smart'})}><I n="Sparkles"/>Smart rotation</button>
        {s.running||s.rotation?<button className="btn secondary" onClick={()=>app.go('Overview')}>View session</button>:
          q.length>0&&<button className="btn primary start" disabled={lockStart} onClick={()=>q.length===1?app.start(q[0].id):app.rotate()}>
            <I n="Play" solid/>{q.length===1?'Start solo':live?'Start rotation':'Preview rotation'}
          </button>}
      </div>
    </div>
    {expanded&&<Ribbon app={app}/>}
    <div className="rotgrid">
      <div className="tower">
        <section className="panel inset builder queue-editor">
          <div className="spread">
            <h2><button className="editor-toggle" aria-label="Queue tools" aria-expanded={expanded} title="Timeline, search, shuffle and quick mix" onClick={toggle}>
              {s.rotation?'Live queue':'Play queue'}<I n={expanded?'ChevronUp':'ChevronDown'} s={14}/>
            </button></h2>
            <div className="flex tiny">
              <button className="btn icon flat" aria-label="Undo" title="Undo" disabled={!s.canUndo} onClick={()=>post('undo')}><I n="Undo"/></button>
              <button className="btn icon flat" aria-label="Redo" title="Redo" disabled={!s.canRedo} onClick={()=>post('redo')}><I n="Redo"/></button>
              <span className="sep"/>
              <button className="btn flat" disabled={q.length<2||!q.some((x,i)=>i>current&&!x.locked)}
                onClick={()=>setDialog('fit')}><I n="Timer"/>Fit time</button>
              <button className="btn secondary" onClick={()=>app.go('Library')}><I n="Plus"/>Add games</button>
            </div>
          </div>
          {!!q.length&&<Strip app={app} toggle={toggle} expanded={expanded}/>}
          {(expanded||!!s.queueSelected.length)&&<Batch app={app} available={available} current={current} expanded={expanded}/>}
          {entries.map(({item,index})=><QueueEntry key={item.id} app={app} item={item} index={index}
            current={current} drag={drag} setDrag={setDrag}/>)}
          {!entries.length&&<div className="empty"><I n="ListPlus" s={30}/>
            <h2>{q.length?'No matching games in the queue':'No games queued'}</h2>
            {q.length?<button className="btn secondary" onClick={()=>app.setState({queueSearch:''})}>Clear search</button>:
              <p>Add a few games or create a smart rotation.</p>}
          </div>}
          {s.confirmClear&&<div className="profile-confirm" role="alert">
            <p>{s.rotation?'Remove all other games and finish after this one?':'Remove all games from the queue?'}</p>
            <div className="profile-actions">
              <button className="btn primary" onClick={()=>{
                if(live)post('clear',{revision:s.queueRevision});
                app.setState({confirmClear:false,...(!live?{queue:[],queueSelected:[]}: {})});
              }}>Confirm clear</button>
              <button className="btn secondary" onClick={()=>app.setState({confirmClear:false})}>Cancel</button>
            </div>
          </div>}
          <div className="spread wrap">
            <small>{s.rotation?'Drag upcoming games to reorder.':q.length===1?'One game runs as an untimed solo.':'Drag to reorder. Locks protect durations.'}</small>
            {!!q.length&&<button className="btn flat" disabled={s.queuePending||s.rotation&&q.length===1}
              onClick={()=>app.setState({confirmClear:true})}><I n="Trash2"/>Clear queue</button>}
          </div>
        </section>
        <details className="help">
          <summary>How queue changes work</summary>
          <p>Click the time strip or queue heading to open timeline editing, search, shuffle and Quick mix. Select unlocked games to change their durations together.</p>
          <p>Changes save as you edit. Editing the active duration keeps elapsed time. Removing the active game asks for confirmation and stops rotation. Clearing the queue keeps the active game. Stop rotation before loading a saved queue.</p>
        </details>
      </div>
      <QueueOptions app={app} openProfile={profiles}/>
    </div>
    {dialog==='fit'&&<Modal kind="queue-dialog" title="Fit queue to time" close={close}>
      <Budget app={app} game={app.game} onClose={close}/>
    </Modal>}
    {dialog==='profile'&&<SavedQueues app={app} close={close} state={s} onChange={v=>app.setState(v)} onAction={app.profileAction}/>}
  </>;
}
