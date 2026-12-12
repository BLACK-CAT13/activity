from pathlib import Path
from playwright.sync_api import sync_playwright
import sys
html=Path(sys.argv[1]).read_text()
checks=[]
def check(name,ok):
 assert ok,name
 checks.append(name);print('PASS',name,flush=True)
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);pg=b.new_page(viewport={'width':1440,'height':900});errs=[];pg.on('pageerror',lambda e:errs.append(str(e)));pg.set_content(html);pg.wait_for_timeout(250)
 check('Dashboard renders',pg.locator('h1').inner_text()=='Overview')
 pg.get_by_role('button',name='Appearance',exact=True).click();shell=pg.locator('.shell');var=lambda key:shell.evaluate('(x,k)=>getComputedStyle(x).getPropertyValue(k).trim()',key)
 before=var('--surface');pg.locator('#tint').fill('85');check('Linked tint changes cards',var('--surface')!=before)
 pg.get_by_text('Tint background and cards together',exact=True).click();canvas=var('--canvas');pg.locator('#card-tint').fill('75');check('Separate card tint leaves canvas unchanged',var('--canvas')==canvas and var('--surface')!=before)
 pg.get_by_role('button',name='Surfaces',exact=True).click();accent=var('--accent');pg.get_by_role('slider',name='Accent hue').press('ArrowRight');check('Independent surface hue leaves accent unchanged',var('--accent')==accent)
 pg.get_by_role('button',name='Dark',exact=True).click();check('Dark theme', 'dark' in shell.get_attribute('class'));pg.get_by_role('button',name='Reset defaults').click();pg.get_by_role('button',name='Done').click()
 pg.get_by_role('button',name='Library',exact=True).click();heart=pg.get_by_role('button',name='Toggle favorite Cyberpunk 2077');check('Heart button enlarged',heart.bounding_box()['width']>=34);heart.click();check('Selected favorite is filled and pressed',heart.get_attribute('aria-pressed')=='true' and heart.locator('svg').evaluate('(x)=>getComputedStyle(x).fill')!='none');heart.click();check('Favorite unselected state',heart.get_attribute('aria-pressed')=='false');pg.locator('#game-search').fill('Elden');check('Search',pg.locator('.game-card').count()==1)
 check('No preview browser errors',not errs)
 # native-mode simulation validates outgoing bridge commands; no OS or Discord access.
 q=b.new_page(viewport={'width':1440,'height':900});errors=[];q.on('pageerror',lambda e:errors.append(str(e)))
 bridge='''<script>window.outbox=[];window.listeners=[];window.chrome=window.chrome||{};window.chrome.webview={postMessage(m){outbox.push(m)},addEventListener(n,f){listeners.push(f)},removeEventListener(){}};window.deliver=m=>listeners.forEach(f=>f({data:m}));</script>'''
 q.set_content(html.replace('<body>','<body>'+bridge));q.wait_for_timeout(200)
 check('Native ready handshake',q.evaluate('outbox.some(m=>m.op===\'ready\')'))
 q.evaluate('''()=>{deliver({type:'catalogue',games:[{id:'1|test.exe',appId:'1',name:'Neutral test',path:'test.exe',status:'Untested'},{id:'2|other.exe',appId:'2',name:'Second test',path:'other.exe',status:'Untested'}]});deliver({type:'state',state:{running:false,paused:false,current:null,elapsed:0,duration:0,remaining:null,rotation:false,queue:[],upcoming:[],favorites:[],repeat:true,defaultMinutes:120,discord:true,realGame:'',records:[],stats:{hours:0,titles:0,sessions:0,days:[0,0,0,0,0,0,0],labels:['M','T','W','T','F','S','S']},settings:{tray:true,discord:true,real:true,recovery:true},catalogueStatus:'Test data'}})}''')
 check('Native snapshot empty session',q.get_by_text('No active session',exact=True).is_visible());q.get_by_role('button',name='Library',exact=True).click();check('Native catalogue uses host data only',q.locator('.game-card').count()==2)
 q.get_by_role('button',name='Toggle favorite Neutral test').click();q.get_by_role('button',name='Add Neutral test to queue').click();q.get_by_role('button',name='Start Neutral test').click();check('Favorite/add/start send typed requests',q.evaluate("['favorite','add','start'].every(op=>outbox.some(m=>m.op===op&&m.id==='1|test.exe'))"))
 q.evaluate('''()=>deliver({type:'state',state:{current:'1|test.exe',running:true,rotation:true,duration:7200,elapsed:123,remaining:7077,memory:21.2,cpu:0.3}})''');check('Native metrics from snapshot',q.get_by_text('21.2 MiB',exact=True).is_visible());q.get_by_role('button',name='Pause',exact=True).click();q.get_by_role('button',name='Next',exact=True).click();q.get_by_role('button',name='Stop',exact=True).click();check('Session commands use bridge',q.evaluate("['pause','next','stop'].every(op=>outbox.some(m=>m.op===op))"));check('No native-mode browser errors',not errors)
 b.close()
print(f'{len(checks)} checks passed');Path(__file__).with_name('BROWSER_TESTS.txt').write_text('\n'.join('PASS '+x for x in checks)+'\n\nChromium using prior offline React runtime; native host mocked. Native build and actual WebView2 integration NOT tested.\n')
