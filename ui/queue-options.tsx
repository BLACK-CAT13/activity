import React, { useEffect, useState } from 'react';
import { live, post } from './elements';
import { Minutes } from './sessions';
import { rotationTime, span } from './studio-model';
import { cleanOrder, reorder } from './workspace-model';
import { I } from './prototype';

function Timing({app}) {
  const s = app.state;
  return <>
    <div className="option">
      <div><b>Repeat queue</b></div>
      <button type="button" role="switch" className="switcher"
        aria-checked={!!s.repeat} aria-label="Repeat queue"
        onClick={()=>live ? post('repeat',{value:!s.repeat}) : app.setState({repeat:!s.repeat})}><i/></button>
    </div>
    <div className="option">
      <div><b>Default duration</b><small>Applies to unlocked defaults</small></div>
      <div className="flex">
        <Minutes className="int" label="Default duration" value={s.defaultMinutes}
          onCommit={minutes=>live ? post('default',{minutes}) : app.setState({defaultMinutes:minutes})}/>min
      </div>
    </div>
  </>;
}

function RandomTimes({app}) {
  const s=app.state, {current}=rotationTime(s);
  const remaining=s.queue.slice(current+1), editable=remaining.filter(q=>!q.locked);
  const selected=editable.filter(q=>s.queueSelected.includes(q.id)).map(q=>q.id);
  const eligible=s.queueSelected.length ? selected.length : editable.length;
  const lo=s.randomDraft?.min??s.randomMin, hi=s.randomDraft?.max??s.randomMax;
  const valid=Number.isInteger(+lo)&&Number.isInteger(+hi)&&+lo>=1&&+hi<=1440&&+lo<=+hi;
  const when=!s.randomDurations?'manual':s.repeat&&s.rerollDurations?'cycle':'start';
  const [notice,setNotice]=useState('');
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),2400);return ()=>clearTimeout(t)},[notice]);
  const save=()=>{
    if(!s.randomDraft||!valid)return;
    if(+lo===s.randomMin&&+hi===s.randomMax){app.setState({randomDraft:null});return}
    app.randomConfig(s.randomDurations,s.rerollDurations);
    setNotice('Range updated');
  };
  const apply=(id)=>{
    if(!valid)return;
    if(when===id && !s.randomDraft)return;
    app.randomConfig(id!=='manual',id==='cycle');
    setNotice('');
  };
  const hint = !remaining.length ? 'No upcoming games.' : !editable.length ? 'Unlock a game to change its time.' :
    !s.repeat ? 'Enable repeat to reroll each cycle.' : when==='cycle' ? 'Rerolls on start and every repeat.' :
    when==='start' ? 'Rerolls once at the start.' : 'Only rolls when you choose.';
  return <>
    <div className="option roll-options">
      <div className="flex"
        onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))save()}}
        onKeyDown={e=>{
          if(e.key==='Enter'&&valid){e.preventDefault();e.target.blur()}
          if(e.key==='Escape'){e.preventDefault();e.stopPropagation();app.setState({randomDraft:null});setNotice('')}
        }}>
        <input className="int" aria-label="Random minimum minutes" title="Minimum minutes" type="number" min="1" max="1440"
          value={lo??''} aria-invalid={!valid} onChange={e=>{setNotice('');app.setState({randomDraft:{min:e.target.value,max:hi}})}}/>
        to
        <input className="int" aria-label="Random maximum minutes" title="Maximum minutes" type="number" min="1" max="1440"
          value={hi??''} aria-invalid={!valid} onChange={e=>{setNotice('');app.setState({randomDraft:{min:lo,max:e.target.value}})}}/>
        min
      </div>
      <button className="btn secondary" disabled={!valid||!eligible||s.queuePending}
        title={selected.length?'Only selected games':'All unlocked upcoming games'}
        onClick={()=>{app.randomDurations(selected);setNotice(eligible+' '+(eligible===1?'game':'games')+' randomized')}}>
        <I n="Dices"/>{'Roll '+(selected.length?'selected':'all')+' ('+eligible+')'}
      </button>
    </div>
    <div role="group" aria-label="When to randomize" className="choices">
      {[['manual','Manual','Choose when to randomize manually'],['start','On start','Randomize when rotation starts'],['cycle','Each cycle',s.repeat?'Randomize on start and every repeat':'Turn on Repeat queue to use this option']].map(([id,label,hint])=>
        <button key={id} aria-pressed={when===id} title={hint} disabled={!valid||(id==='cycle'&&!s.repeat)}
          onClick={()=>apply(id)}>{label}</button>)}
    </div>
    <small role="status">
      {valid ? notice || hint+' Locked times stay fixed.' : <>Enter 1–1,440 minutes, with minimum first. <button className="link" onClick={()=>app.setState({randomDraft:null})}>Reset range</button></>}
    </small>
  </>;
}

function Profiles({app,open}) {
  const s=app.state;
  return <>
    <div className="spread">
      <small>{s.profiles.length} of 50 saved</small>
      <button className="btn flat link" disabled={!s.queue.length||s.profiles.length>=50||s.profilePending}
        onClick={()=>open('')}><I n="Plus"/>Save current</button>
    </div>
    <div className="savedList">
      {s.profiles.map(name=>{
        const info=s.profileDetails?.find(x=>x.name===name);
        return <button key={name} onClick={()=>open(name)} aria-label={'Manage '+name} title={name}>
          <I n="Folder" s={16}/><b>{name}</b>
          {info&&<small>{info.count} · {span(info.minutes*60)}</small>}<I n="ChevronRight" s={14}/>
        </button>;
      })}
    </div>
  </>;
}

const names={preferences:'Timing',random:'Random durations',profiles:'Saved queues'};
export function QueueOptions({app,openProfile}) {
  const [drag,setDrag]=useState(null);
  const order=app.state.rotationOrder.filter(x=>x!=='help');
  const move=(key,target)=>{
    if(key&&target&&key!==target)app.setRotationOrder(reorder(order,key,target));
    setDrag(null);
  };
  return <aside className="tower toolsCol">
    {order.map((id,i)=><section className="panel inset settingblock" key={id} data-rotation-panel={id}
      onDragOver={e=>{if(drag!==null)e.preventDefault()}}
      onDrop={e=>{e.preventDefault();move(drag,id)}}>
      <div className="spread toolHead">
        <h3>{names[id]}</h3>
        <div className="flex tiny">
          {[-1,1].map(d=><button className="btn icon flat" key={d} disabled={!order[i+d]}
            aria-label={'Move '+names[id]+(d<0?' up':' down')} onClick={()=>move(id,order[i+d])}>
            <I n={d<0?'ChevronUp':'ChevronDown'} s={15}/>
          </button>)}
          <span draggable onDragStart={e=>{setDrag(id);e.dataTransfer.setData('text/plain',id)}}
            onDragEnd={()=>setDrag(null)} className="grip" title="Drag to reorder"><I n="GripVertical" s={16}/></span>
        </div>
      </div>
      {id==='preferences'?<Timing app={app}/>:id==='random'?<RandomTimes app={app}/>:<Profiles app={app} open={openProfile}/>}
    </section>)}
    {order.join()!==Object.keys(names).join()&&<button className="btn flat" onClick={()=>app.setRotationOrder(cleanOrder([]))}>Reset order</button>}
  </aside>;
}
