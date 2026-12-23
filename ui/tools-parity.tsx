import React, { useEffect, useLayoutEffect, useState, useRef } from 'react';
import { I } from './prototype';
import { live, post, Button } from './elements';
import { percent, secondary, validPercent } from './visual-system';
import { FullResources } from './dashboard';
import { ActivityData } from './discovery';

export function Drawer({title,kind,close,children,footer,closeLabel='Close'}) {
  const ref=useRef(null);
  useLayoutEffect(()=>{
    const el=ref.current, opener=document.activeElement;
    el.showModal();
    (el.querySelector('[data-initial]')||el.querySelector('button'))?.focus({preventScroll:true});
    return ()=>{el.close();if(opener?.isConnected)opener.focus({preventScroll:true})};
  },[]);
  return <dialog ref={ref} aria-label={title} className={'modal '+kind} onCancel={e=>{e.preventDefault();close()}}
    onClick={e=>{
      if(e.target!==ref.current)return;
      const r=ref.current.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
    }}>
    <header><h2>{title}</h2><button className="btn icon dim" aria-label={closeLabel} onClick={close}><I n="X"/></button></header>
    <section className="inside">{children}</section>
    {footer&&<footer>{footer}</footer>}
  </dialog>
}
export function Choices({all,value,set,label}) {
  return <div className="choices" role="group" aria-label={label}>
    {all.map(v=><button key={v} aria-pressed={v===value} onClick={()=>set(v)}>{v}</button>)}
  </div>
}
export function Heading({title,sub,children}) {
  return <div className="pageHeading"><div className="flex"><h1>{title}</h1>{sub}</div><div className="flex">{children}</div></div>
}
export function Toggle({title,hint,value,change}) {
  return <div className="option"><div><b>{title}</b>{hint&&<small>{hint}</small>}</div>
    <button aria-label={title} className="switcher" role="switch" aria-checked={!!value} onClick={()=>change(!value)}><i/></button>
  </div>
}
function Jump({title,hint,icon,onClick}) {
  return <button className="jump" onClick={onClick}><I n={icon}/><span className="two"><b>{title}</b><small>{hint}</small></span><I n="ChevronRight"/></button>
}

const metrics={cpu:['CPU','Cpu'],gpu:['GPU','Gpu'],ram:['RAM','MemoryStick'],vram:['VRAM','HardDrive']};
const metricKeys=Object.keys(metrics);
function read(k,fallback) {
  try {return JSON.parse(localStorage.getItem(k))??fallback} catch {return fallback}
}

// Preserve gaps in sensor reports. A missing reading should never look like a measured zero.
export function Plot({values,bars,small=false}) {
  const x=i=>i*470/Math.max(1,values.length-(bars?0:1));
  const segments=[];
  values.forEach((v,i)=>{
    if(!validPercent(v))return;
    if(!validPercent(values[i-1]))segments.push([]);
    segments.at(-1).push([x(i),100-v]);
  });
  return <svg className="plot" viewBox="0 0 470 100" preserveAspectRatio="none" aria-hidden="true">
    {!small&&[0,25,50,75,100].map(y=><line key={y} x1="0" x2="470" y1={y} y2={y} stroke="var(--line)" strokeDasharray="4 4"/>)}
    {bars?values.map((v,i)=>validPercent(v)&&<rect key={i} x={x(i)} y={100-v} width={7} height={v} rx="2" fill="var(--col)" opacity={.85}/>)
      :segments.map((points,i)=>points.length===1?<circle key={i} cx={points[0][0]} cy={points[0][1]} r="2" fill="var(--col)"/>:
        <g key={i}>
          <polygon points={points[0][0]+',100 '+points.join(' ')+' '+points.at(-1)[0]+',100'} fill="var(--col)" opacity=".09"/>
          <polyline points={points.join(' ')} stroke="var(--col)" strokeWidth={small?1.6:2.3} fill="none" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
        </g>)}
  </svg>
}
export function Resources({app}) {
  const s=app.state;
  const [paused,freeze]=useState(null);
  const [bars,style]=useState(()=>read('activity-resource-bars',false)===true);
  const [visible,select]=useState(()=>{
    const saved=read('activity-resource-metrics',null);
    const found=metricKeys.filter(k=>Array.isArray(saved)&&saved.includes(k));
    return found.length?found:metricKeys;
  });
  const history=(paused||s.resourceHistory).slice(-48);
  const sample=history.at(-1);
  const age=(Date.parse(sample?.timestamp)-Date.parse(history[0]?.timestamp))/1000;
  const save=(k,v)=>{try {localStorage.setItem(k,JSON.stringify(v))}catch{app.toast('Resource view settings could not be saved')}};
  const interval=seconds=>live?post('resourceInterval',{seconds}):app.setState({resourceSeconds:seconds});
  return <>
    <Heading title="Resources" sub={<span className="count">{paused?'Paused':window.activityDemo?'Simulated':sample?'Live':'Waiting'}</span>}>
      <Choices label="Chart style" all={['Lines','Bars']} value={bars?'Bars':'Lines'} set={v=>{style(v==='Bars');save('activity-resource-bars',v==='Bars')}}/>
      <button className="btn secondary" onClick={()=>freeze(paused?null:s.resourceHistory.slice(-48))}><I n={paused?'Play':'Pause'}/>{paused?'Resume':'Pause'}</button>
    </Heading>
    <section className="spread wrap rsettings"><div className="flex wrap">
      {metricKeys.map(k=><button className="btn flat" key={k} aria-pressed={visible.includes(k)} disabled={visible.length===1&&visible[0]===k}
        onClick={()=>{const next=metricKeys.filter(m=>m===k?!visible.includes(m):visible.includes(m));select(next);save('activity-resource-metrics',next)}}>
        <I n={metrics[k][1]}/>{metrics[k][0]}</button>)}
    </div><div className="flex">
      <select aria-label="Chart palette" value={s.theme.resourcePalette} onChange={e=>app.theme('resourcePalette',e.target.value)}>
        <option value="individual">Distinct colors</option><option value="soft">Soft tones</option><option value="accent">Theme accent</option>
      </select>
      <select value={s.resourceSeconds} aria-label="Refresh rate" onChange={e=>interval(+e.target.value)}>
        {[1,2,5].map(v=><option value={v} key={v}>Every {v}s</option>)}
      </select>
    </div></section>
    <div className="plotgrid">{visible.map(k=>{
      const values=history.map(h=>h[k]),available=values.filter(validPercent);
      return <section key={k} className="panel inset chart" style={{'--col':'var(--metric-'+k+')'}}>
        <div className="spread"><h2 className="flex"><I n={metrics[k][1]} s={21}/>{metrics[k][0]}</h2><b>{secondary(k,sample)}</b></div>
        <strong>{percent(sample?.[k])}</strong><Plot values={values} bars={bars}/>
        <div className="spread"><small>{Number.isFinite(age)?Math.round(age)+'s '+(paused?'span':'ago'):'Waiting for readings'}</small>
        <small>Peak {percent(Math.max(...available))} · {paused?'Paused':sample?'Now':'—'}</small></div>
      </section>
    })}</div>
    <p className="fine">Last 48 samples on a 0–100% scale. Unavailable readings are shown as N/A. Pausing freezes these charts only.</p>
    <details className="help sensorDetails"><summary>Live traces, baselines, processes and extended sensors</summary>
      <FullResources sample={s.resourceSample} history={s.resourceHistory} live={live}
        seconds={s.resourceSeconds} extended={s.extendedSensors}
        onExtended={value=>live?post('extendedSensors',{value}):app.setState({extendedSensors:value})}
        onInterval={interval}/>
    </details>
  </>
}

function SoftwareUpdates({app}) {
  return <>
<p className="section-copy">
  Running Activity {app.state.appVersion}. Check the private repository for an approved release.
</p>
<div className="discover-tools">
  <label>
    Release channel{' '}
    <select
      aria-label="Release channel"
      value={app.state.updateChannel || 'stable'}
      disabled={app.state.updateStatus === 'checking'}
      onChange={(e) => {
        const updateChannel = e.target.value;
        app.setState({ updateChannel, updateStatus: '', updateMessage: '' });
        try {
          localStorage.setItem('activity-update-channel', JSON.stringify(updateChannel));
        } catch {
          app.toast('Channel changed for this session. Could not save the preference.');
        }
      }}
    >
      <option value="stable">Stable</option>
      <option value="beta">Beta</option>
      <option value="development">Development</option>
    </select>
  </label>
  <Button
    data-check-updates
    icon="refresh"
    disabled={!app.state.updateChannel || app.state.updateStatus === 'checking'}
    onClick={() => {
      app.setState({
        updateStatus: 'checking',
        updateMessage: 'Checking the ' + app.state.updateChannel + ' channel…',
      });
      post('checkUpdates', { channel: app.state.updateChannel });
    }}
  >
    {app.state.updateStatus === 'checking' ? 'Checking…' : 'Check for updates'}
  </Button>
  {app.state.updateStatus === 'available' && (
    <Button
      data-review-update
      kind="primary"
      onClick={() => {
        app.setState({ updateStatus: 'opening', updateMessage: 'Opening updater…' });
        post('reviewUpdate', { channel: app.state.updateChannel });
      }}
    >
      Review update
    </Button>
  )}
</div>
<div role="status" aria-live="polite" data-update-status={app.state.updateStatus}>
  {app.state.updateMessage && <p className="section-copy">{app.state.updateMessage}</p>}
</div>
<p className="footnote">
  {app.state.updateStatus === 'available'
    ? 'Building requires Node.js with npm and the .NET 10 SDK. You’ll confirm the build and installation separately.'
    : 'Requires Git for Windows with access to the private repository. Checking leaves your session running.'}
</p>
  </>
}
export function Settings({app}) {
  const s=app.state,t=s.theme;
  const [page,choose]=useState('General');
  const q=(s.preferencesQuery||'').trim().toLowerCase();
  const query=preferencesQuery=>app.setState({preferencesQuery});
  const pages=['General','Sessions','Library & data',...(live&&!window.activityDemo?['Software updates']:[]),'About'];
  const icons={'General':'Settings2','Sessions':'Play','Library & data':'HardDrive','Software updates':'RefreshCw','About':'Info'};
  const matches=(group,keywords)=>q?(group+' '+keywords).toLowerCase().includes(q):page===group;
  const toggle=(key,title,hint,group='General')=>matches(group,title+' '+hint)&&<Toggle title={title} hint={hint} value={s.settings[key]} change={()=>app.toggle(key)}/>;
  return <>
    <Heading title="Settings">
      <input type="search" className="toolSearch" aria-label="Search settings" placeholder="Search settings" value={s.preferencesQuery||''} onChange={e=>query(e.target.value)}/>
    </Heading>
    <div className="settingsGrid"><nav className="subnav" aria-label="Settings sections">
      {pages.map(v=><button key={v} className="btn flat" aria-pressed={!q&&page===v} onClick={()=>{choose(v);query('')}}><I n={icons[v]}/>{v}</button>)}
      <small className="creator">Activity {s.appVersion||'preview'}<br/>Developed by BLACK CAT</small>
    </nav><section className="panel inset settingPage">
      <h2>{q?'Search results':page}</h2>
      {matches('General','Appearance home theme artwork font color accent text size spacing window frame')&&
        <Jump title="Appearance" hint={t.mode+' · '+(t.font==='System'?'Inter':t.font)+' · '+t.text+'%'} icon="Palette" onClick={()=>app.setState({appearance:true})}/>}
      {matches('General','Studio layout widgets shelves')&&<Jump title="Studio layout" hint="Choose shelves and save arrangements" icon="LayoutDashboard" onClick={()=>{app.go('Studio');app.setState({studioLayout:true})}}/>}
      {matches('General','Game health artwork paths duplicates detection')&&<Jump title="Game health" hint="Review artwork, rules and compatibility" icon="ScanSearch" onClick={()=>app.setState({tool:'health'})}/>}
      {toggle('tray','Minimize to system tray','Keep Activity available in the notification area')}
      {toggle('discord','Discord monitoring','Pause sessions when the desktop client closes')}
      {matches('General','Compact navigation icons')&&<Toggle title="Compact navigation" hint="Use icons for all pages" value={s.sidebarMini} change={app.toggleSidebar}/>}
      {toggle('real','Real-game monitoring','Pause while a game is detected','Sessions')}
      {toggle('recovery','Automatic recovery','Recover after unexpected worker termination','Sessions')}
      {!live&&toggle('history','Keep local history','Store session records locally','Sessions')}
      {!live&&toggle('art','Cache artwork','Keep artwork available offline','Library & data')}
      {s.checkpoint&&!s.running&&matches('Sessions','Interrupted session recovery')&&<Jump title="Interrupted session" hint="Review session" icon="Play" onClick={()=>app.setState({tool:'recovery'})}/>}
      {live&&matches('Sessions','Real-game diagnostics monitoring check scan now')&&<div className="nativeDiagnostics">
        <h3>Real-game diagnostics</h3>
        <p className="fine">{s.monitorKnown?s.realGame||'No confirmed game detected':'Monitoring status unknown'}</p>
        <p className="fine">{s.monitorDetail||'Waiting for scan'} · {s.lastMonitor||'—'}</p>
        {s.realGamePid>0&&<p className="fine monitor-path">PID {s.realGamePid} · {s.realGamePath}</p>}
        <button className="btn secondary" onClick={()=>post('scan')}><I n="RefreshCw"/>Scan now</button>
      </div>}
      {matches('Library & data','collections backup restore export health artwork data')&&<ActivityData app={app}/>}
      {live&&!window.activityDemo&&matches('Software updates','check for updates release channel stable development beta')&&<SoftwareUpdates app={app}/>}
      {matches('About','Activity version BLACK CAT')&&<div><h3>Activity {s.appVersion||'preview'}</h3><p className="fine">Developed by BLACK CAT</p>
        <p className="fine">Activity manages local sessions and timed rotations. Session records measure local worker activity. Compatibility is recorded manually.</p></div>}
      <p className="fine noMatch">No matching settings. Try “theme” or “updates”.</p>
    </section></div>
  </>
}
