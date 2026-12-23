// Dimensions in CSS pixels measured against Activity-7.1-Prototype.html.
// The fixture provides the same number of rows as the Studio reference.
// No fixture or sample catalogue is packaged with Activity.
const { chromium } = require('playwright');
const path = require('node:path');
const {pathToFileURL}=require('node:url');
const assert = require('node:assert/strict');
(async()=>{
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
  try {
    const p=await browser.newPage({viewport:{width:1258,height:946}, reducedMotion:'reduce'});
    p.setDefaultTimeout(5000);
    const errors=[];
    p.on('pageerror', e=>errors.push(e.message));
    await p.addInitScript({path:path.join(__dirname,'desktop-fixture.js')});
    await p.goto(pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../ui'),'index.html')).href);
    const click=name=>p.getByRole('button',{name,exact:true}).first().click();
    await p.waitForSelector('.play-room');
    await p.evaluate(()=>{
      const {s,games}=fixture;
      s.queue=[1,5,6,4,2].map((k,i)=>({id:games[k].id,minutes:[19,33,23,18,43][i]}));
      s.repeat=false;
      fixture.state();
    });
    await click('Studio');
    await p.evaluate(()=>document.fonts.ready);
    const box=async selector=>p.locator(selector).first().boundingBox();
    const hero=await box('.heroart'), portrait=await box('.portrait');
    assert(Math.abs(portrait.width-portrait.height)<1 && Math.abs(portrait.width-222)<5);
    assert(Math.abs(hero.height-278)<6&&Math.abs(hero.width-768)<12);
    assert.equal(await p.locator('.wrow.selected .two b').innerText(),'Cyberpunk 2077');
    assert.equal(await p.locator('.pageStudio .progress>.spread').evaluate(n=>getComputedStyle(n).backgroundColor),'rgba(0, 0, 0, 0)');
    assert.equal(await p.locator('.portrait [data-cover="1"]').count(),1);
    await click('Start rotation');
    await click('Pause');
    await click('Resume');
    await click('Next');
    await p.waitForFunction(()=>document.querySelector('.wrow.selected b')?.textContent==='Red Dead Redemption 2');
    await click('Library');
    await click('Select games');
    assert(await p.locator('.floating.dock').isHidden());
    await click('Exit selection');
    await click('Stop');
    const cover=await box('.games .tile .cover');
    assert(Math.abs(cover.width-181)<6&&Math.abs(cover.height-170)<6);
    await click('Rotation');
    assert.equal(await p.locator('.timeline>div').count(),5);
    assert.equal(await p.locator('.tape').count(),0);
    assert(Math.abs((await box('.entry')).height-67)<3);
    for(const [width,height] of [[840,580],[940,680],[1024,768],[1100,768],[1150,720],[1258,946],[1366,768],[1920,1080]]){
      await p.setViewportSize({width,height});
      for(const name of ['Studio','Library','Rotation','History','Resources','Notes','Settings']){
        await click(name);
        const clipped=await p.evaluate(()=>{
          const outside=selector=>[...document.querySelectorAll(selector)].filter(n=>{
            const b=n.getBoundingClientRect();return b.width>0&&(b.x< -1||b.right>innerWidth+1);
          }).map(n=>n.getAttribute('aria-label')||n.className);
          const main=document.querySelector('.main');
          return [...outside('.protoMast button, .mainplay button, .pageHeading button, .library-pane .controls button'),...(main.scrollWidth>main.clientWidth+2?['page overflow']:[])];
        });
        assert.deepEqual(clipped,[],name+' at '+width+': '+clipped);
      }
    }
    assert.deepEqual(errors,[]);
    console.log('PASS reference dimensions, live queue, selection, 56 screen/size checks');
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
