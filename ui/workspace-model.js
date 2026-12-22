const sections=['preferences','random','profiles','help'];
function cleanOrder(value){const result=[];for(const id of Array.isArray(value)?value:[])if(sections.includes(id)&&!result.includes(id))result.push(id);return [...result,...sections.filter(x=>!result.includes(x))]}
// Move rather than swap. The target is the final position.
function reorder(order,id,target){const a=cleanOrder(order),from=a.indexOf(id),to=a.indexOf(target);if(from<0||to<0||from===to)return a;a.splice(from,1);a.splice(to,0,id);return a}
function validName(name){return typeof name==='string'&&name.trim().length>=1&&name.trim().length<=60&&!/[\u0000-\u001f\u007f-\u009f]/.test(name)}
function matchingName(names,input){const n=input.trim();return names.includes(n)?n:names.find(x=>x.toLowerCase()===n.toLowerCase())||null}
function duration(n){return Number.isFinite(n)?Math.floor(n/60)+'h '+n%60+'m':'—'}
function filterNotes(notes,query,kind,status){const q=query.trim().toLowerCase();return notes.filter(n=>(kind==='All'||n.kind===kind)&&(status==='All'||(status==='Open'?!n.resolved:n.resolved))&&(!q||[n.title,n.body,n.kind].join(' ').toLowerCase().includes(q)))}
const emptyNote=()=>({id:'',title:'',body:'',kind:'Note',resolved:false});
module.exports={sections,cleanOrder,reorder,validName,matchingName,duration,filterNotes,emptyNote};
