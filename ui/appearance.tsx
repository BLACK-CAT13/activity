import React,{useState,useRef,useLayoutEffect} from 'react';
import {Icon,Art} from './elements';
import {Choices,Toggle,Drawer} from './tools-parity';
import {themeVars,presets,workspaceLook} from './visual-system';

function ColorPicker({value, surface, change}){
  const drag=(e)=>{
    const r=e.currentTarget.getBoundingClientRect(),dx=e.clientX-r.left-r.width/2,dy=e.clientY-r.top-r.height/2;
    if(Math.hypot(dx,dy)<9)return;
    change(Math.round(Math.atan2(dy,dx)*180/Math.PI+450)%360);
  };
  const name=surface?'Surface':'Accent';
  return <div className="tone-picker">
    <div role="slider" aria-label={name+' hue'} aria-valuemin={0} aria-valuemax={359}
      aria-valuenow={value} aria-valuetext={value+' degrees'} tabIndex={0}
      className="wheel" onPointerDown={e=>{
        if(!e.isPrimary||e.button!==0)return;
        e.currentTarget.setPointerCapture(e.pointerId);drag(e)
      }} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))drag(e)}}
      onKeyDown={e=>{
        const steps={ArrowLeft:-3,ArrowDown:-3,ArrowRight:3,ArrowUp:3,PageDown:-15,PageUp:15,Home:-value,End:359-value};
        if(steps[e.key]!=null){e.preventDefault();change((value+steps[e.key]+360)%360)}
      }}>
      <div className="wheel-inner"><span style={{background:'hsl('+value+',75%,57%)'}}/></div>
      <span className="wheel-handle" style={{transform:'translate(-50%,-50%) rotate('+value+'deg) translateY(-55px)',background:'hsl('+value+',75%,55%)'}}/>
    </div>
    <div className="tone-picks">
      <div className="tone-title"><b>{name} color</b><span>{value}°</span></div>
      <div className="swatches">
        {[224,266,178,145,35,7,330].map(h=><button type="button" key={h}
          aria-label={'Set '+name.toLowerCase()+' hue '+h} title={name+' · '+h+'°'}
          aria-pressed={value===h} style={{background:'hsl('+h+',70%,56%)'}}
          onClick={()=>change(h)}>{value===h&&<Icon name="check" size={14}/>}</button>)}
      </div>
      <div className="tone-help">{surface?'Tint backgrounds and cards. The two values above show their final colors.':'Highlights, primary buttons and active controls.'}</div>
    </div>
  </div>
}
function Choice({label,value,options,onPick,extra=''}) {
  return <div className={'qt-segments '+extra} role="group" aria-label={label}>
    {options.map(item=>{const [v,name,icon]=Array.isArray(item)?item:[item,item];
      return <button key={v} aria-pressed={value===v} className={value===v?'selected':''}
        onClick={()=>onPick(v)}>{icon&&<Icon name={icon} size={15}/>} {name}</button>
    })}
  </div>
}
function Level({label,id,value,onPick}){
  return <div className="tint-level"><label htmlFor={id}>{label}</label>
    <input id={id} min="0" max="100" type="range" value={value} onChange={e=>onPick(+e.target.value)}/>
    <span>{value}%</span></div>
}
function Setting({name,value,options,change}){
  return <label className="look-row">{name}
    <select aria-label={name} value={value} onChange={e=>change(e.target.value)}>
      {options.map(choice=><option key={choice[0]} value={choice[0]}>{choice[1]}</option>)}
    </select>
  </label>
}
function PlayerAppearance({app,defaults,previousLook,previewLook}){
  const s=app.state, t=s.theme, modal=useRef(null);
  const [tab,setTab]=useState(s.theater||previousLook?'Player':'Colors');
  const [target,setTarget]=useState('Accent');
  const [before,setBefore]=useState(null);
  const [feedback,setFeedback]=useState('');
  const edits=patch=>{setBefore(null);app.setState(st=>({theme:{...st.theme,...patch}}))};
  const put=(prop,v)=>edits({[prop]:v});
  const close=()=>app.setState({appearance:false});
  useLayoutEffect(()=>{
    const d=modal.current, opener=document.activeElement;
    d.showModal();
    d.querySelector('[aria-label="Close appearance"]').focus({preventScroll:true});
    return ()=>{d.close();if(opener?.isConnected)opener.focus({preventScroll:true})}
  },[]);
  const keys=e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return}
    if(e.key!=='Tab')return;
    const els=Array.from(modal.current.querySelectorAll('button:enabled,input:enabled,select:enabled,[tabindex="0"]')).filter(x=>x.getClientRects().length);
    const first=els[0],last=els.at(-1);
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
  };
  const snapshot=(patch,description)=>{
    setBefore({theme:t,sidebarMini:s.sidebarMini});
    setFeedback(description);
    app.setState(patch)
  };
  const oled=t.mode==='OLED', surface=target==='Surfaces';
  const colors=themeVars(t,t.mode==='Dark'||oled||(t.mode==='System'&&matchMedia('(prefers-color-scheme: dark)').matches));
  const tintCards=t.linkTint?t.tint:t.cardTint;
  const blank=(oled||!t.tint)&&!tintCards;
  const seed=blank?(oled?{cardTint:35,linkTint:false}:t.linkTint?{tint:35}:{tint:35,cardTint:35}):{};
  const hue=surface?t.surfaceHue??t.hue:t.hue;
  const tone=v=>edits(surface?{...seed,surfaceHue:v}:{hue:v});
  const chooseTab=v=>{setTab(v);modal.current.querySelector('.look-scroll').scrollTop=0};
  return <dialog className="appearance-pop new-look" aria-label="Appearance" aria-modal="true" ref={modal}
    onClick={e=>{if(e.target===e.currentTarget){const r=modal.current.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}}}
    onCancel={e=>{e.preventDefault();close()}} onKeyDown={keys}>
    <div className="look-header">
      <div className="look-head"><Icon name="palette" size={20}/><h2>Appearance</h2>
        <button className="icon-btn" aria-label="Close appearance" onClick={close}><Icon name="close"/></button>
      </div>
      <Choice label="Appearance sections" value={tab} onPick={chooseTab} options={['Colors','Player','Interface']}/>
    </div>
    <div className="look-scroll">
      <div hidden={tab!=='Colors'} className="look-colors">
        <Choice label="Theme" extra="theme-segments" value={t.mode} onPick={m=>put('mode',m)}
          options={[[ 'Light','Light','sun' ],['Dark','Dark','moon'],['OLED','OLED','square'],['System','System','monitor']]}/>
        <div className="look-paint">
          <div className="paint-target" role="group" aria-label="Color target">
            <button onClick={()=>setTarget('Accent')} aria-pressed={!surface} aria-label="Accent">
              <span className="ink-dot"/><span>Accent<small>{colors['--accent-solid']}</small></span>
              {!surface&&<Icon size={16} name="check"/>}
            </button>
            <button onClick={()=>setTarget('Surfaces')} aria-pressed={surface} aria-label="Surfaces">
              <span className="paper-dot"/><span>Surfaces<small>{colors['--canvas']} · {colors['--surface']}</small></span>
              {surface&&<Icon size={16} name="check"/>}
            </button>
          </div>
          <ColorPicker value={hue} change={tone} surface={surface}/>
          {surface&&<label className="look-check"><input type="checkbox" checked={t.surfaceHue==null}
            onChange={e=>edits({...seed, surfaceHue:e.target.checked?null:t.hue})}/>Match accent color</label>}
          {surface&&<div className="look-tint">
            {!oled&&<Level label={t.linkTint?'Background & cards':'Background tint'} id="tint" value={t.tint} onPick={v=>put('tint',v)}/>}
            {(oled||!t.linkTint)&&<Level label="Card tint" id="card-tint" value={tintCards}
              onPick={v=>edits({cardTint:v,linkTint:false})}/>}
            {!oled?<label className="look-check"><input type="checkbox" checked={t.linkTint}
              onChange={e=>edits({linkTint:e.target.checked, cardTint:t.tint})}/>Tint background and cards together</label>
              :<p className="tone-help">OLED keeps the canvas black. Player artwork is controlled separately.</p>}
            {surface&&blank&&<p className="tone-help">Tint is off. Picking a color starts at 35%.</p>}
          </div>}
        </div>
        <div className="theme-presets">
          <strong>Presets</strong>
          <div>{presets.filter(p=>p.mode!=='OLED').map(({name,...p})=>{
            const q=themeVars({...p,linkTint:false},p.mode!=='Light');
            const chosen=Object.entries(p).every(([k,v])=>t[k]===v)&&tintCards===p.cardTint;
            return <button key={name} aria-pressed={chosen} onClick={()=>snapshot({theme:{...t,...p,linkTint:false}},name+' applied')}>
              <i style={{background:q['--surface']}}><b style={{background:q['--accent-solid']}}/></i>{name}
            </button>
          })}</div>
        </div>
      </div>
      <div hidden={tab!=='Player'} className="look-block appearance-player">
        <strong>Player covers</strong>
        <Choice label="Player covers" options={['Illustrated','Originals']} value={t.playerCovers} onPick={v=>put('playerCovers',v)}/>
        <p>{t.playerCovers==='Originals'?'Use original game art when available.':'Use the bundled artwork. Custom covers still take priority.'}</p>
        <strong>Home artwork</strong>
        <Choice label="Home artwork" options={['Summit','Game cover','Minimal']} value={t.artStyle} onPick={v=>put('artStyle',v)}/>
        <p>Minimal shows the theme background most clearly. Game cover uses colors from the active title.</p>
        <div className="look-buttons">
          <strong>Restore a look</strong>
          <p>Match preview restores the original dark colors, font, covers, artwork and navigation. You can undo this before closing.</p>
          <div className="profile-actions">
            <button className="btn" onClick={()=>snapshot(previewLook(t),'Player look restored')}>Match preview</button>
            {previousLook&&<button className="btn" onClick={()=>snapshot(previousLook,'Earlier look restored')}>Previous look</button>}
          </div>
        </div>
      </div>
      <div hidden={tab!=='Interface'} className="look-block">
        <strong>Text size</strong>
        <Choice label="Text size" value={t.text} options={[[90,'90%'],[100,'100%'],[110,'110%'],[120,'120%']]} onPick={v=>put('text',v)}/>
        <Setting name="Font" value={t.font} options={[[ 'System','Activity default'],['Arial','Arial'],['Georgia','Georgia']]} change={v=>put('font',v)}/>
        <strong>Density</strong>
        <Choice label="Density" value={t.density} options={['Comfortable','Compact']} onPick={v=>put('density',v)}/>
        <div className="look-row">Animations<button role="switch" aria-label="Animations" aria-checked={t.motion} className={'switch '+(t.motion?'on':'')} onClick={()=>put('motion',!t.motion)}/></div>
        <Setting name="Resource colors" value={t.resourcePalette} options={[[ 'individual','Individual metric colors'],['accent','Match accent'],['soft','Soft metric colors']]} change={v=>put('resourcePalette',v)}/>
        <Setting name="Window frame" value={t.chrome} options={[[ 'integrated','Integrated'],['native','Native Windows']]} change={v=>put('chrome',v)}/>
        {window.activityDemo&&<p>The window frame changes only in the desktop app.</p>}
        <div className="look-buttons">
          <strong>Reset appearance</strong>
          <p>Restore colors, artwork, typography, spacing and navigation to their initial settings.</p>
          <button className="btn" onClick={()=>snapshot({theme:{...defaults},sidebarMini:false},'Defaults restored')}>Reset defaults</button>
        </div>
      </div>
    </div>
    <div className="look-footer">
      <span role="status">{s.lookError?'Could not save appearance':before?feedback:window.activityDemo?'Preview settings only':'Saved automatically'}</span>
      {before&&<button className="text-button" onClick={()=>{app.setState(before);setBefore(null);setFeedback('')}}>Undo</button>}
      <button className="btn primary" onClick={close}>Done</button>
    </div>
  </dialog>
}

// Player retains its existing artwork controls. The workspace uses the approved two-wheel drawer.
export function Appearance({scope,...props}){
  return scope?<div className={'appearanceHost'+scope}><WorkspaceAppearance {...props}/></div>:<PlayerAppearance {...props}/>
}
function WorkspaceAppearance({app,defaults}){
  const s=app.state,t=workspaceLook(s.theme);
  const [initial]=useState(()=>({theme:s.theme,librarySize:s.librarySize,sidebarMini:s.sidebarMini}));
  const [tab,choose]=useState('Colors');
  const set=patch=>app.setState(st=>({theme:{...workspaceLook(st.theme),workspaceColors:true,...patch}}));
  const oled=t.mode==='OLED',dark=t.mode==='Dark'||oled||(t.mode==='System'&&matchMedia('(prefers-color-scheme: dark)').matches);
  const colors=themeVars(t,dark),close=()=>app.setState({appearance:false});
  const range=(label,key,min=0,max=100,step=1)=><label className="range">
    <span className="spread"><b>{label}</b><small>{t[key]}%</small></span>
    <input type="range" aria-label={label} value={t[key]} min={min} max={max} step={step} onChange={e=>set({[key]:+e.target.value})}/>
  </label>;
  const preview=s.current||s.queue[0]?.id||app.games()[0]?.id;
  return <Drawer title="Appearance" kind="look" closeLabel="Close appearance" close={close}
    footer={<>
      <button className="btn flat" onClick={()=>app.setState({theme:{...defaults},librarySize:'Medium',sidebarMini:false})}>Defaults</button>
      <button className="btn secondary" onClick={()=>app.setState(initial)}>Revert</button>
      <button className="btn primary" onClick={close}>Done</button>
    </>}>
    <Choices label="Appearance sections" value={tab} set={choose} all={['Colors','Player','Interface']}/>
    {s.lookError&&<p className="warn" role="alert">Could not save appearance</p>}
    {tab==='Colors'?<>
      <div className="colorsample">{[['Background','--canvas'],['Card','--surface'],['Accent','--accent-solid']].map(([label,key])=>
        <div key={key}><small>{label}</small><b>{colors[key]}</b></div>)}</div>
      <Choices label="Theme" value={t.mode} set={mode=>set({mode,...(mode==='OLED'?{linkTint:false,cardTint:t.linkTint?t.tint:t.cardTint}:{})})}
        all={['System','Light','Dark','OLED']}/>
      <ColorPicker value={t.hue} change={hue=>set({hue})}/>
      <hr/>
      <ColorPicker surface value={t.surfaceHue??t.hue} change={surfaceHue=>set({surfaceHue,...(oled?{cardTint:t.cardTint||35,linkTint:false}:{tint:t.tint||35,...(!t.cardTint&&!t.linkTint?{cardTint:35}:{})})})}/>
      {!oled?<>{range('Background tint','tint')}<Toggle title="Match card tint" value={t.linkTint} change={linkTint=>set({linkTint,cardTint:t.tint})}/></>
        :<p>OLED keeps the background pure black. Card tint remains adjustable.</p>}
      {(!t.linkTint||oled)&&range('Card tint','cardTint')}
      <h3>Presets</h3>
      <div className="pills colorProfiles">{[{name:'Rose',mode:'Dark',hue:345,surfaceHue:236,tint:20,cardTint:20},
        {name:'Iris',mode:'Dark',hue:258,surfaceHue:236,tint:20,cardTint:20},...presets].map(({name,...palette})=>
        <button key={name} aria-label={name==='OLED'?'OLED preset':name} onClick={()=>set({...palette,linkTint:palette.mode!=='OLED'&&palette.cardTint===palette.tint})}>
          <i style={{background:'hsl('+palette.hue+',76%,60%)'}}/>{name}
        </button>)}
      </div>
      <Toggle title="Match surface hue to accent" value={t.surfaceHue==null} change={match=>set({surfaceHue:match?null:t.hue})}/>
    </>:tab==='Player'?<>
      {preview&&<div className={'demoArt '+(t.ambient?'lit':'')}><span className={'portrait '+t.shape}><Art id={preview}/></span></div>}
      <h3>Studio cover shape</h3>
      <Choices value={t.shape} set={shape=>set({shape})} all={['Square','Rounded','Circle']}/>
      <Toggle title="Artwork glow" hint="Use the cover colors in Studio." value={t.ambient} change={ambient=>set({ambient})}/>
      <h3>Player covers</h3>
      <Choices value={t.playerCovers} set={playerCovers=>set({playerCovers})} all={['Illustrated','Originals']}/>
      <h3>Home artwork</h3>
      <Choices value={t.artStyle} set={artStyle=>set({artStyle})} all={['Summit','Game cover','Minimal']}/>
    </>:<>
      <h3>Interface font</h3><Choices value={t.font==='System'?'Inter':t.font} set={font=>set({font:font==='Inter'?'System':font})} all={['Inter','Arial','Georgia']}/>
      {range('Text size','text',90,120,5)}
      <h3>Library cover size</h3><Choices value={s.librarySize} set={librarySize=>app.setState({librarySize})} all={['Small','Medium','Large']}/>
      <Toggle title="Compact spacing" value={t.density==='Compact'} change={compact=>set({density:compact?'Compact':'Comfortable'})}/>
      <Toggle title="Motion effects" value={t.motion} change={motion=>set({motion})}/>
      <Setting name="Resource colors" value={t.resourcePalette} options={[[ 'individual','Distinct colors'],['accent','Match accent'],['soft','Soft tones']]} change={resourcePalette=>set({resourcePalette})}/>
      <Setting name="Window frame" value={t.chrome} options={[[ 'integrated','Integrated'],['native','Native Windows']]} change={chrome=>set({chrome})}/>
    </>}
  </Drawer>
}
