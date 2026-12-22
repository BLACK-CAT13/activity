import React, {useEffect, useState} from 'react';
import {Icon, live, post} from './elements';
import {Minutes} from './sessions';
import {rotationTime} from './studio-model';

export function Timing({app}) {
  const s=app.state;
  return <div className="timing-options">
    <label className="timing-repeat">
      <button type="button" role="switch" className={'switch '+(s.repeat?'on':'')}
        aria-checked={!!s.repeat} aria-label="Repeat queue"
        onClick={()=> live ? post('repeat',{value:!s.repeat}) : app.setState({repeat:!s.repeat})}/>
      Repeat queue
    </label>
    <label className="timing-default" title="For games using the default duration">
      Default
      <Minutes label="Default duration" value={s.defaultMinutes} onCommit={minutes=>live ? post('default',{minutes}) : app.setState({defaultMinutes:minutes})}/>
      <span>min</span>
    </label>
  </div>
}

export function RandomTimes({app}) {
  const s=app.state, {current}=rotationTime(s);
  const remaining=s.queue.slice(current+1), editable=remaining.filter(q=>!q.locked);
  const selected=editable.filter(q=>s.queueSelected.includes(q.id)).map(q=>q.id);
  const eligible=s.queueSelected.length?selected.length:editable.length;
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
  const status = !valid?'Enter 1–1,440 minutes, with minimum first.':
    !remaining.length?'No upcoming games.':!editable.length?'Unlock a game to change its time.':
    selected.length?selected.length+' selected':editable.length+' eligible'+(editable.length<remaining.length?' · '+(remaining.length-editable.length)+' locked':'');
  return <div className="random-time">
    <div role="group" aria-label="When to randomize" className="qt-segments">
      {[['manual','Manual','Choose when to randomize manually'],['start','On start','Randomize when rotation starts'],['cycle','Each cycle',s.repeat?'Randomize on start and every repeat':'Turn on Repeat queue to use this option']].map(([id,label,hint])=>
        <button key={id} aria-pressed={when===id} title={hint} disabled={!valid||(id==='cycle'&&!s.repeat)}
          onClick={()=>apply(id)}>{label}</button>)}
    </div>
    <div className="random-range">
      <div className="range-values"
        onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))save()}}
        onKeyDown={e=>{
          if(e.key==='Enter'&&valid){e.preventDefault();e.target.blur()}
          if(e.key==='Escape'){e.preventDefault();e.stopPropagation();app.setState({randomDraft:null});setNotice('')}
        }}>
        <input aria-label="Random minimum minutes" title="Minimum minutes" type="number" min="1" max="1440"
          value={lo} aria-invalid={!valid} onChange={e=>{setNotice('');app.setState({randomDraft:{min:e.target.value,max:hi}})}}/>
        <span>to</span>
        <input aria-label="Random maximum minutes" title="Maximum minutes" type="number" min="1" max="1440"
          value={hi} aria-invalid={!valid} onChange={e=>{setNotice('');app.setState({randomDraft:{min:lo,max:e.target.value}})}}/>
        <span>min</span>
      </div>
      <button className="btn do-random" disabled={!valid||!eligible||s.queuePending}
        title={selected.length?'Only selected games':'All unlocked upcoming games'}
        onClick={()=>{app.randomDurations(selected);setNotice(eligible+' '+(eligible===1?'game':'games')+' randomized')}}>
        <Icon name="shuffle" size={15}/>{selected.length?'Randomize '+eligible:'Randomize now'}
      </button>
    </div>
    <div className={'random-status'+(!valid?' error':'')} role="status">
      <span>{valid&&notice?notice:status}</span>
      {!valid?<button onClick={()=>app.setState({randomDraft:null})}>Reset range</button>:
        !s.repeat?<span>Enable repeat for cycles</span>:when==='cycle'?<span>On start and every repeat</span>:null}
    </div>
  </div>
}
