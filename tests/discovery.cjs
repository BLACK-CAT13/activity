const {chromium}=require("playwright"),path=require("node:path"),assert=require("node:assert/strict"),{pathToFileURL}=require("node:url");
(async()=>{
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
try{
 const p=await b.newPage({viewport:{width:1360,height:820},offline:true,reducedMotion:'reduce'}),errors=[];
 p.setDefaultTimeout(4600);
 p.on('pageerror',e=>errors.push(e.message));
 await p.addInitScript({path:path.resolve(__dirname,'desktop-fixture.js')});
 await p.goto(pathToFileURL(path.resolve(__dirname,'../ui/index.html')).href);
 const click=async s=>p.getByRole('button',{name:s,exact:true}).first().click(),photo=async s=>{if(process.env.ACTIVITY_SHOTS){await p.waitForTimeout(220);await p.screenshot({path:process.env.ACTIVITY_SHOTS+'/'+s+'.png'})}};
 await click('Library');await photo('games');
 await p.setViewportSize({width:840,height:720});await photo('narrow');
 await click('Add games');await click('Game health');await photo('health');await click('Done');
 await click('Details for Cyberpunk 2077');await p.getByLabel('Search aliases').fill('cityrunner');await click('Close');
 await p.getByLabel('Search games').fill('cityrunner');assert.equal(await p.locator('.matchCard').count(),1);await photo('query');await click('Clear search');
 await click('Select games');await click('Select page');await click('Collect');await p.getByLabel('Collection name').fill('Tonight');await click('Create');await click('Collections');await p.locator('.booklist .colrow button').filter({hasText:'Tonight'}).click();
 assert((await p.locator('.games .tile').count())>0);
 await click('Rotation');await photo('rot');await click('Smart rotation');await photo('smart');
 await p.getByLabel('Available minutes').fill('1');assert(await p.locator('.discovery .primary').isDisabled());await click('Cancel');
 await click('Settings');await photo('settings');assert((await p.locator('.creator').innerText()).includes('Developed by BLACK CAT'));
 await p.getByLabel('Search settings').fill('backup');await photo('backup');await click('Export JSON');
 assert(await p.evaluate(()=>fixture.requests.some(r=>r.op==='backup'&&JSON.parse(r.library).groups[0].name==='Tonight')));
 assert.deepEqual(errors,[]);console.log('PASS library rules, aliases, collections, planner validation, credit, backup request');
}finally{await b.close()}
})();
