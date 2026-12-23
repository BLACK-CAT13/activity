import React,{useRef,useLayoutEffect} from 'react';
const icons=require('./workspace-icons.json');
const I=({n,s=17,solid=false})=><svg aria-hidden="true" width={s} height={s} viewBox="0 0 24 24" fill={solid?'currentColor':'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{(icons[n]||icons.Info).map(([tag,props],k)=>React.createElement(tag,{...props,key:k}))}</svg>;
function B({icon,s,label,title=label,children,solid,cls='',...props}){return <button type="button" className={'btn '+(children?'':'icon ')+cls} aria-label={label} title={title} {...props}>{icon&&<I n={icon} s={s} solid={solid}/>}{children}</button>}
const Logo=()=><div className="logo"><svg aria-hidden="true" width="31" height="28" viewBox="0 0 40 34"><path fill="currentColor" d="M1 31 17 3h9L10 31ZM15 31l6-11h9l-6 11h-4l-2-3h-5l-2 3Z M25 14l4-8 10 25h-9Z"/></svg>Activity</div>
function Modal({kind,title,close,back,children,foot,wide=false}){
 const ref=useRef();
 useLayoutEffect(()=>{const d=ref.current,previous=document.activeElement;d.showModal();(d.querySelector('[data-initial]')||d.querySelector('button'))?.focus({preventScroll:true});return ()=>{d.close();if(previous?.isConnected)previous.focus({preventScroll:true})}},[]);
 return <dialog ref={ref} className={'modal '+(wide?'center ':'')+kind} aria-label={title} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current){const {left,right,top,bottom}=ref.current.getBoundingClientRect();if(e.clientX<left||e.clientX>right||e.clientY<top||e.clientY>bottom)close()}}}>
 <header>{back&&<B label="Back" icon="ArrowLeft" cls="dim" onClick={back}/>}<h2>{title}</h2><B label="Close" icon="X" cls="dim" onClick={close}/></header>
 <section className="inside">{children}</section>{foot&&<footer>{foot}</footer>}</dialog>
}
export {I,B,Logo,Modal};
