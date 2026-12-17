const assert=require('node:assert/strict');
const {themeVars,ratio,parse,secondary,gauge,percent,layoutSpan,presets}=require('./ui/visual-system.js');
let checks=0,min=Infinity;
for(const mode of ['Light','Dark','OLED'])for(const hue of [0,35,60,82,120,174,210,270,330])for(const tint of [0,50,100])for(const cardTint of [0,100])for(const resourcePalette of ['accent','soft','individual']){
 const v=themeVars({mode,hue,surfaceHue:(hue+100)%360,tint,cardTint,linkTint:false,resourcePalette},mode!=='Light');
 for(const bg of ['--canvas','--surface','--soft'])for(const fg of ['--fg','--muted','--accent']){
  const r=ratio(parse(v[fg]),parse(v[bg]));min=Math.min(min,r);assert(r>=4.5,fg+' against '+bg+' '+r);checks++;
 }
 assert(ratio(parse(v['--on-accent']),parse(v['--accent-solid']))>=4.5);checks++;
 assert(ratio(parse(v['--accent']),parse(v['--accent-soft']))>=4.5);checks++;
 for(const k of ['cpu','ram','gpu','vram'])for(const bg of ['--surface','--soft']){assert(ratio(parse(v['--metric-'+k]),parse(v[bg]))>=3);checks++;}
}
assert.equal(secondary('cpu',{cpuTemp:51}),'51°C');
assert.equal(secondary('gpu',{gpuTemp:0}),'0°C');
assert.equal(secondary('ram',{ramUsed:12.8,ramTotal:32}),'12.8 / 32 GiB');
assert.equal(secondary('vram',{}),'N/A');
assert.equal(percent(null),'N/A');assert.equal(percent(0),'0%');assert.equal(percent(101),'N/A');assert.equal(gauge(101),0);assert.equal(gauge(100),100);
assert.equal(layoutSpan(1),3);assert.equal(layoutSpan(20),12);assert.equal(layoutSpan(6),6);
assert.deepEqual(presets.map(p=>p.name),['Lime','Clean light','Soft rose','Slate blue','Midnight','Neutral','OLED']);checks+=13;
console.log('PASS: '+checks+' theme contrast, gauge, sensor display and resize helper assertions; minimum text contrast '+min.toFixed(3));
