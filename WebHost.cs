using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

// The old controls are retained as a private engine adapter, not a displayed frontend.
internal sealed partial class MainWindow {
    private WebView2 web;
    private bool webReady, manualPaused; private string webStartupError="";
    private List<GameRule> sentCatalogue;
    private readonly JavaScriptSerializer wire = new JavaScriptSerializer { MaxJsonLength=32*1024*1024, RecursionLimit=50 };
    private readonly SemaphoreSlim artworkSlots=new SemaphoreSlim(3,3);
    private readonly HashSet<string> artworkInFlight=new HashSet<string>();
    private const string WebOrigin="https://gal.local/";
    private async void OpenWebHost() {
        foreach(Control c in Controls)c.Visible=false;
        web=new WebView2 { Dock=DockStyle.Fill }; Controls.Add(web); web.BringToFront();
        try {
            string ui=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"ui");
            if(!File.Exists(Path.Combine(ui,"index.html")))throw new IOException("Web interface missing. Keep the release folder together.");
            Directory.CreateDirectory(Path.Combine(LocalStore.Root,"artwork"));
            var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(LocalStore.Root,"webview2-v5"));
            await web.EnsureCoreWebView2Async(env); if(closing)return;
            var core=web.CoreWebView2;core.Settings.AreDevToolsEnabled=false;core.Settings.AreDefaultContextMenusEnabled=false;core.Settings.AreHostObjectsAllowed=false;core.Settings.IsWebMessageEnabled=true;
            core.SetVirtualHostNameToFolderMapping("gal.local",ui,CoreWebView2HostResourceAccessKind.DenyCors);
            core.SetVirtualHostNameToFolderMapping("gal-art.local",Path.Combine(LocalStore.Root,"artwork"),CoreWebView2HostResourceAccessKind.DenyCors);
            core.NavigationStarting+=delegate(object o,CoreWebView2NavigationStartingEventArgs e){if(e.Uri!=WebOrigin+"index.html")e.Cancel=true;};
            core.NewWindowRequested+=delegate(object o,CoreWebView2NewWindowRequestedEventArgs e){e.Handled=true;};
            core.PermissionRequested+=delegate(object o,CoreWebView2PermissionRequestedEventArgs e){e.State=CoreWebView2PermissionState.Deny;};
            core.WebMessageReceived+=OnWebMessage;
            core.ProcessFailed+=delegate{webReady=false;StopAll();LocalStore.Log("webview-failed","Stopped local session after renderer failure");};
            core.Navigate(WebOrigin+"index.html");
        } catch(Exception ex){webStartupError=ex.Message;LocalStore.Log("webview-start-error",ex.Message);if(LocalStore.TestMode)return;MessageBox.Show(this,"The modern interface could not start. Install or repair the Microsoft Edge WebView2 Runtime and retry.\n\n"+ex.Message,"Activity",MessageBoxButtons.OK,MessageBoxIcon.Error);Close();}
    }
    internal static int RunWebSmoke(string report){int exit=1;string result="WebView2 startup did not complete.";using(var window=new MainWindow()){
        window.Shown+=async delegate {try {
            // A cold WebView runs on a newly created profile. Keep the overall
            // smoke-test deadline and require the real bridge handshake.
            for(int i=0;i<240&&!window.webReady&&window.webStartupError.Length==0;i++)await Task.Delay(250);
            if(!window.webReady)throw new IOException(window.webStartupError.Length>0?window.webStartupError:
                (window.web?.CoreWebView2==null?"WebView2 runtime initialization timed out.":"WebView2 ready handshake timed out after runtime initialization."));
            var browser=window.web.CoreWebView2;
            if(await browser.ExecuteScriptAsync("Boolean(document.querySelector('.play-room h1') && document.querySelector('.collection-stage') && document.querySelector('.player-dock'))")!="true")throw new IOException("Player did not render.");
            if(await browser.ExecuteScriptAsync("(()=>{const tabs=[...document.querySelectorAll('.dest-main button span')];return document.querySelector('.room-wall')?.dataset.style==='Game cover' && tabs.length===5 && (innerWidth<=820 || tabs.every(t=>t.getBoundingClientRect().width>0))})()")!="true")throw new IOException("Default Player background or navigation mismatch.");
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Studio\"]').click()");
            await Task.Delay(250);
            if(await browser.ExecuteScriptAsync("Boolean(document.querySelector('.pageStudio .heroempty, .pageStudio .heroart') && document.querySelector('.widgetqueue') && document.querySelector('.recentShelf') && document.querySelector('.monitorStrip'))")!="true")throw new IOException("Studio, queue or game browser missing.");
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Session status\"]').click()");
            await Task.Delay(120);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.versionBox button')).find(b=>b.textContent.trim()==='Theater').click()");
            await Task.Delay(250);
            string js=await browser.ExecuteScriptAsync("Boolean(document.querySelector('.shell') && document.querySelector('h1') && document.querySelector('.home-screen .feature.idle') && document.querySelector('.rail') && document.querySelector('.mast nav') && !document.querySelector('.sidebar') && document.querySelector('.kicker').textContent.includes('No active session'))");
            if(js!="true")throw new IOException("Expected idle theater was not rendered.");
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='My dashboard').click()");
            await Task.Delay(250);
            if(await browser.ExecuteScriptAsync("Boolean(!document.querySelector('.topbar') && document.querySelector('.activity-dashboard') && document.querySelector('.resource-panel') && !document.querySelector('.panel.recent'))")!="true")throw new IOException("Default dashboard or header regression.");
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Customize dashboard\"]').click()");
            await Task.Delay(350);
            if(await browser.ExecuteScriptAsync("Boolean(document.querySelector('.dashboard-edit') && document.querySelector('.widget-resize'))")!="true")throw new IOException("Dashboard customization mode did not open.");
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Add widget').click()");
            await Task.Delay(350);
            if(await browser.ExecuteScriptAsync("document.querySelectorAll('.widget-frame').length===5")!="true")throw new IOException("Dashboard add-widget regression.");
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Reset layout').click()");
            await Task.Delay(350);
            if(await browser.ExecuteScriptAsync("document.querySelectorAll('.widget-frame').length===4")!="true")throw new IOException("Dashboard reset regression.");
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.getAttribute('aria-label')==='Resources').click()");
            await Task.Delay(350);
            await browser.ExecuteScriptAsync("document.querySelector('.sensorDetails summary').click()");
            await Task.Delay(150);
            if(await browser.ExecuteScriptAsync("Boolean(document.querySelector('h1')?.textContent==='Resources' && document.body.innerText.includes('N/A') && document.body.innerText.includes('Application process breakdown'))")!="true")throw new IOException("Resource page unavailable-state regression.");
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.getAttribute('aria-label')==='Settings').click()");
            await Task.Delay(350);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.subnav button')).find(b=>b.textContent.trim()==='Software updates').click()");
            await Task.Delay(150);
            if(await browser.ExecuteScriptAsync("document.body.innerText.includes('Check for updates')")!="true")throw new IOException("Update settings missing.");
            if(await browser.ExecuteScriptAsync("document.body.innerText.includes('Developed by BLACK CAT')")!="true")throw new IOException("Developer credit missing in Settings.");
            string defaultChannel=BuildVersion.Contains("-beta.")?"beta":BuildVersion.Contains("-dev.")?"development":"stable";
            if(await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Release channel\"]').value")!=window.wire.Serialize(defaultChannel))
                throw new IOException("This build did not default to its own release channel.");
            if(defaultChannel!="beta"){
                await browser.ExecuteScriptAsync("(()=>{const s=document.querySelector('[aria-label=\"Release channel\"]');s.value='beta';s.dispatchEvent(new Event('change',{bubbles:true}))})()");
                await Task.Delay(150);
            }
            await browser.ExecuteScriptAsync("document.querySelector('[data-check-updates]').click()");
            for(int i=0; i<160; i++){
                await Task.Delay(200);
                if(window.updateOffer!=null && await browser.ExecuteScriptAsync("Boolean(document.querySelector('[data-review-update]'))")=="true")break;
                if(await browser.ExecuteScriptAsync("Boolean(document.querySelector('[data-update-status=error]'))")=="true")
                    throw new IOException("In-app update check failed. "+await browser.ExecuteScriptAsync("document.querySelector('[data-update-status]').textContent"));
            }
            if(window.updateOffer?.Channel!="beta" ||
                await browser.ExecuteScriptAsync("Boolean(document.querySelector('[data-update-status=available]')?.textContent.includes('999.0.0-beta.1') && document.querySelector('[data-review-update]'))")!="true")
                throw new IOException("Beta check did not offer the isolated release in Settings.");
            // Exercise real rendered components with isolated, explicitly synthetic telemetry.
            window.PostWeb(new{type="resources",sample=new ResourceSample{timestamp=DateTime.UtcNow.ToString("o"),cpu=8,cpuTemp=51,ram=40,ramUsed=12.8,ramTotal=32,gpu=3,gpuTemp=38,vram=18,vramUsed=2.2,vramTotal=12,gpuPower=16,gpuClock=405,gpuFanRpm=0,cpuName="CPU fixture",gpuName="GPU fixture",cores=new[]{new CoreReading{name="CPU / Core #1",load=12}}}});
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.getAttribute('aria-label')==='Resources').click()");
            await Task.Delay(300);
            await browser.ExecuteScriptAsync("document.querySelector('.sensorDetails summary').click()");
            await Task.Delay(150);
            if(await browser.ExecuteScriptAsync("Boolean(document.querySelector('[data-metric=cpu]').innerText.includes('51°C')&&document.querySelector('[data-metric=gpu]').innerText.includes('38°C')&&document.querySelector('[data-detail=gpu]').innerText.includes('0 RPM')&&document.querySelector('[data-detail=cpu]').innerText.includes('Core #1'))")!="true")throw new IOException("Monitor temperature, zero RPM or per-core fixture regression.");
            foreach(string style in new[]{"compact","rings","details","history"}){
                await browser.ExecuteScriptAsync("(()=>{let s=document.querySelector('[aria-label=\"Monitor style\"]');s.value='"+style+"';s.dispatchEvent(new Event('change',{bubbles:true}));})()");
                await Task.Delay(150);
                if(await browser.ExecuteScriptAsync("Boolean(document.querySelector('.style-"+style+"')&&document.querySelectorAll('.monitor-card').length===4)")!="true")throw new IOException("Monitor style regression: "+style);
            }
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.getAttribute('aria-label')==='Overview').click()");
            await Task.Delay(200);
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Session status\"]').click()");
            await Task.Delay(100);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.diagnostics button')).find(b=>b.textContent.trim()==='Customize dashboard').click()");
            await Task.Delay(150);
            foreach(int width in new[]{900,1360}){
                window.Size=new System.Drawing.Size(width,740);
                await Task.Delay(250);
                foreach(string direction in new[]{"ArrowLeft","ArrowLeft","ArrowLeft","ArrowRight","ArrowRight","ArrowRight","ArrowRight","ArrowRight","ArrowRight","ArrowRight","ArrowRight","ArrowRight"}){
                    await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Resize System resources\"]').dispatchEvent(new KeyboardEvent('keydown',{key:'"+direction+"',bubbles:true,cancelable:true}))");
                    await Task.Delay(35);
                    if(await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.monitor-card')).every(e=>e.scrollWidth<=e.clientWidth+3)")!="true")throw new IOException("Monitor card overflows horizontally after widget resize at window width "+width);
                }
            }
            // Verify both height and width changes, with all display modes in the actual dashboard.
            foreach(string style in new[]{"compact","rings","details","history"}){
                await browser.ExecuteScriptAsync("(()=>{let s=document.querySelector('[data-widget=resources] [aria-label=\"Monitor style\"]');s.value='"+style+"';s.dispatchEvent(new Event('change',{bubbles:true}));})()");
                foreach(string key in Enumerable.Repeat("ArrowLeft",9).Concat(Enumerable.Repeat("ArrowUp",6))){
                    await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Resize System resources\"]').dispatchEvent(new KeyboardEvent('keydown',{key:'"+key+"',bubbles:true,cancelable:true}))");
                }
                await Task.Delay(180);
                if(await browser.ExecuteScriptAsync("Boolean(document.querySelector('[data-widget=resources] .style-"+style+"')&&Array.from(document.querySelectorAll('[data-widget=resources] .monitor-card')).every(e=>e.scrollWidth<=e.clientWidth+3))")!="true")throw new IOException("Dashboard monitor layout/style regression: "+style);
                foreach(string key in Enumerable.Repeat("ArrowRight",9).Concat(Enumerable.Repeat("ArrowDown",6))){await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Resize System resources\"]').dispatchEvent(new KeyboardEvent('keydown',{key:'"+key+"',bubbles:true,cancelable:true}))");}
                await Task.Delay(150);
                if(await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('[data-widget=resources] .monitor-card')).every(e=>e.scrollWidth<=e.clientWidth+3)")!="true")throw new IOException("Expanded monitor layout regression: "+style);
            }
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.getAttribute('aria-label')==='Appearance').click()");
            await Task.Delay(200);
            foreach(string preset in new[]{"Soft rose","Midnight","Neutral"}){
                await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.theme-presets button')).find(b=>b.textContent.trim()==='"+preset+"').click()");
                await Task.Delay(150);
                if(await browser.ExecuteScriptAsync("Boolean(getComputedStyle(document.querySelector('.shell')).getPropertyValue('--metric-cpu').trim())")!="true")throw new IOException("Theme metric palette missing.");
            }
            if(await browser.ExecuteScriptAsync("Boolean(document.querySelector('.window-chrome')&&!document.querySelector('.topbar'))")!="true"||window.FormBorderStyle!=FormBorderStyle.None)throw new IOException("Integrated chrome did not remove native title bar.");
            window.ApplyWindowTheme(true,false,"#15171c","#f2f4f7");
            if(window.FormBorderStyle!=FormBorderStyle.Sizable)throw new IOException("Native window frame fallback failed.");
            // Isolated UX tests use real bridge handlers and never launch workers.
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Close appearance\"]').click()");
            await Task.Delay(100);
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Session status\"]').click()");
            await Task.Delay(140);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.diagnostics button')).find(b=>b.textContent.trim()==='Compact navigation').click()");
            await Task.Delay(100);
            if(await browser.ExecuteScriptAsync("Boolean(document.querySelector('.tight-nav')&&document.querySelector('[aria-label=\"Notes\"]'))")!="true")throw new IOException("Compact navigation regression.");
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.diagnostics button')).find(b=>b.textContent.trim()==='Expand navigation').click()");
            await Task.Delay(130);
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Session status\"]').click()");
            await Task.Delay(100);
            if(await browser.ExecuteScriptAsync("Boolean(!document.querySelector('.tight-nav'))")!="true")throw new IOException("Expanded navigation regression.");
            window.ReplaceQueue(new[]{new GameRule{Id="101",Name="Fixture A",Path="a.exe",Minutes=31,DurationLocked=true},new GameRule{Id="102",Name="Fixture B",Path="b.exe",Minutes=47}});
            window.SendCatalogue();window.SendWebState();
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Rotation\"]').click()");
            await Task.Delay(180);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Start rotation').click()");
            await Task.Delay(250);
            if(window.rotation==null||window.rotation.Current.Id!="101"||window.session!=null)throw new IOException("Start rotation UI-to-backend command regression.");
            await browser.ExecuteScriptAsync("window.chrome.webview.postMessage({op:'fitQueue',minutes:54,activeId:'101|a.exe',revision:"+window.queueRevision+"})");
            await Task.Delay(180);
            if(window.rotation.Current.Id!="101" || window.rotation.Next.Minutes!=54)throw new IOException("Budget changed active title or failed to update upcoming time.");
            await browser.ExecuteScriptAsync("window.chrome.webview.postMessage({op:'undo'})");
            await Task.Delay(180);
            if(window.rotation.Next.Minutes!=47)throw new IOException("Live budget undo failed.");
            await browser.ExecuteScriptAsync("window.chrome.webview.postMessage({op:'stop'})");
            await Task.Delay(180);
            if(window.rotation!=null)throw new IOException("Rotation stop command regression.");
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Rotation\"]').click()");
            await Task.Delay(150);
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Show timeline editor\"]').click()");
            await Task.Delay(100);
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Move Saved queues up\"]').click()");
            await Task.Delay(100);
            if(await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('[data-rotation-panel]')).map(e=>e.dataset.rotationPanel).join(',')==='preferences,profiles,random'")!="true")throw new IOException("Rotation panel reorder regression.");
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Reset order').click()");
            await Task.Delay(100);
            if(await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('[data-rotation-panel]')).map(e=>e.dataset.rotationPanel).join(',')==='preferences,random,profiles'")!="true")throw new IOException("Queue tools reset failed.");
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.toolsCol button')).find(b=>b.textContent.trim()==='Save current').click()");
            await Task.Delay(100);
            await browser.ExecuteScriptAsync("(()=>{let e=document.querySelector('[aria-label=\"Profile name\"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'UX fixture');e.dispatchEvent(new Event('input',{bubbles:true}));})()");
            await Task.Delay(100);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.saved-queues button')).find(b=>b.textContent.trim()==='Save as new').click()");
            await Task.Delay(250);
            if(!window.state.Profiles.ContainsKey("UX fixture")||window.state.Profiles["UX fixture"].Count!=2)throw new IOException("Profile UI save regression.");
            if(await browser.ExecuteScriptAsync("Boolean(document.querySelector('.queue-dialog').getAttribute('aria-label')==='UX fixture'&&document.querySelector('.profile-summary').innerText.includes('2 games'))")!="true")throw new IOException("Profile preview/selection regression.");
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.saved-queues button')).find(b=>b.textContent.trim()==='Update…').click()");
            await Task.Delay(100);
            if(await browser.ExecuteScriptAsync("Boolean(document.querySelector('.profile-confirm'))")!="true")throw new IOException("Overwrite confirmation missing.");
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.profile-confirm button')).find(b=>b.textContent.trim()==='Cancel').click()");
            window.ReplaceQueue(new[]{new GameRule{Id="103",Name="Fixture C",Path="c.exe",Minutes=5}});window.SendCatalogue();window.SendWebState();
            await Task.Delay(150);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.saved-queues button')).find(b=>b.textContent.trim()==='Load…').click()");
            await Task.Delay(100);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.profile-confirm button')).find(b=>b.textContent.trim()==='Confirm').click()");
            await Task.Delay(250);
            if(window.queue.Items.Count!=2||!((GameRule)window.queue.Items[0]).DurationLocked)throw new IOException("Profile load did not restore saved titles and lock.");
            await browser.ExecuteScriptAsync("document.querySelector('.queue-dialog [aria-label=\"Close\"]').click()");
            await Task.Delay(100);
            await browser.ExecuteScriptAsync("document.querySelector('.queue-editor [aria-label=\"Undo\"]').click()");
            await Task.Delay(200);
            if(window.queue.Items.Count!=1||((GameRule)window.queue.Items[0]).Id!="103")throw new IOException("Undo after profile load failed.");
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Notes\"]').click()");
            await Task.Delay(150);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.pageHeading button')).find(b=>b.textContent.trim()==='New note').click()");
            await Task.Delay(150);
            await browser.ExecuteScriptAsync("(()=>{let e=document.querySelector('[aria-label=\"Note title\"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'UX note');e.dispatchEvent(new Event('input',{bubbles:true}));})()");
            await Task.Delay(100);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Add note').click()");
            await Task.Delay(250);
            if(!NotesStore.Read().Any(n=>n.title=="UX note"))throw new IOException("Notes UI save failed.");
            if(await browser.ExecuteScriptAsync("Boolean(Array.from(document.querySelectorAll('.noteTile')).some(e=>e.innerText.includes('UX note')))")!="true")throw new IOException("Saved note missing from notebook.");
            string firstNoteId=NotesStore.Read().Single(n=>n.title=="UX note").id;
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.pageHeading button')).find(b=>b.textContent.trim()==='New note').click()");
            await Task.Delay(150);
            if(await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Note title\"]').value===''")!="true")throw new IOException("New note editor did not clear after creation.");
            await browser.ExecuteScriptAsync("(()=>{let e=document.querySelector('[aria-label=\"Note title\"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'Second UX note');e.dispatchEvent(new Event('input',{bubbles:true}));})()");
            await Task.Delay(100);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Add note').click()");
            await Task.Delay(250);
            if(NotesStore.Read().Count!=2||!NotesStore.Read().Any(n=>n.id==firstNoteId&&n.title=="UX note"))throw new IOException("Consecutive note creation overwrote first note.");
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.noteTile')).find(b=>b.querySelector('b').textContent==='UX note').click()");
            await Task.Delay(100);
            await browser.ExecuteScriptAsync("(()=>{let e=document.querySelector('[aria-label=\"Note title\"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'Updated UX note');e.dispatchEvent(new Event('input',{bubbles:true}));})()");
            await Task.Delay(100);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Save changes').click()");
            await Task.Delay(250);
            if(NotesStore.Read().Count!=2||NotesStore.Read().Single(n=>n.id==firstNoteId).title!="Updated UX note"||!NotesStore.Read().Any(n=>n.title=="Second UX note"))throw new IOException("Note edit affected another note.");
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.noteTile')).find(b=>b.querySelector('b').textContent==='Updated UX note').click()");
            await Task.Delay(150);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Save as new').click()");
            await Task.Delay(250);
            if(NotesStore.Read().Count!=3||NotesStore.Read().Count(n=>n.title=="Updated UX note")!=2)throw new IOException("Save as new did not create a distinct note.");
            // The new editor and the WebView2 bridge are exercised against the same private test profile.
            window.ReplaceQueue(new[]{new GameRule{Id="101",Name="Fixture A",Path="a.exe",Minutes=31,DurationLocked=true},new GameRule{Id="102",Name="Fixture B",Path="b.exe",Minutes=47}});
            window.all=new List<GameRule>{
                new GameRule{Id="103",Name="Mix C",Path="c.exe"},
                new GameRule{Id="104",Name="Mix D",Path="d.exe"}
            };
            window.SendCatalogue();window.SendWebState();
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Overview\"]').click()");
            await Task.Delay(220);
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Appearance\"]').click()");
            await Task.Delay(150);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.new-look .look-header button')).find(b=>b.textContent.trim()==='Player').click()");
            await Task.Delay(100);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.look-buttons button')).find(b=>b.textContent.trim()==='Match preview').click()");
            await Task.Delay(180);
            if(await browser.ExecuteScriptAsync("(()=>{const sleeve=document.querySelector('.game-case[aria-current] .illustrated .sleeve');const dock=document.querySelector('.player-dock')?.getBoundingClientRect();return !!sleeve && sleeve.dataset.cover===document.querySelector('.room-wall .sleeve')?.dataset.cover && !!document.querySelector('.appearance-player [aria-pressed=true]') && dock.width>=Math.min(innerWidth*.73, innerHeight*1.49)})()")!="true")throw new IOException("Player cover, backdrop or dock mismatch.");
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Close appearance\"]').click()");
            await Task.Delay(100);
            // Exercise the published controls and local IndexedDB store in the isolated WebView profile.
            await browser.ExecuteScriptAsync("document.querySelector('.cover-edit').click()");
            for(int i=0;i<40 && await browser.ExecuteScriptAsync("document.querySelectorAll('.cover-options button').length===32")!="true";i++)await Task.Delay(75);
            if(await browser.ExecuteScriptAsync("document.querySelectorAll('.cover-options button').length===32")!="true")throw new IOException("Cover choices unavailable.");
            await browser.ExecuteScriptAsync("document.querySelectorAll('.cover-options button')[16].click()");
            await Task.Delay(100);
            await browser.ExecuteScriptAsync("document.querySelector('.desk-sheet footer .primary').click()");
            for(int i=0;i<40 && await browser.ExecuteScriptAsync("!document.querySelector('.cover-composer')")!="true";i++)await Task.Delay(75);
            if(await browser.ExecuteScriptAsync("Boolean(!document.querySelector('.cover-composer') && document.querySelector('.game-case[aria-current] [data-cover=\"16\"]') && document.querySelector('.room-wall [data-cover=\"16\"]'))")!="true")throw new IOException("Saving the cover did not update the selected card and backdrop.");
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Open play queue\"]').click()");
            await Task.Delay(150);
            if(await browser.ExecuteScriptAsync("Boolean(document.querySelector('.play-list .line-grip:enabled'))")!="true")throw new IOException("Player queue controls stayed disabled after rotation stop.");
            await browser.ExecuteScriptAsync("document.querySelector('.play-list .line-grip').click()");
            await Task.Delay(120);
            await browser.ExecuteScriptAsync("document.querySelector('.line-moves button:last-child').click()");
            await Task.Delay(220);
            if(((GameRule)window.queue.Items[0]).Id!="102")throw new IOException("Player queue did not move the first item to the end.");
            await browser.ExecuteScriptAsync("document.querySelector('.lineup-info [aria-label=\"Undo\"]').click()");
            await Task.Delay(220);
            if(((GameRule)window.queue.Items[0]).Id!="101" || !((GameRule)window.queue.Items[0]).DurationLocked)throw new IOException("Player queue undo lost the original order or lock.");
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Close dialog\"]').click()");
            await Task.Delay(120);
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Rotation\"]').click()");
            await Task.Delay(200);
            if(await browser.ExecuteScriptAsync("document.querySelectorAll('.rotgrid .timeline > div').length===2")!="true")throw new IOException("Missing queue duration strip.");
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Show timeline editor\"]').click()");
            await Task.Delay(180);
            if(await browser.ExecuteScriptAsync("document.querySelectorAll('.tape .clip').length===2")!="true")throw new IOException("Missing visual timeline.");
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='Quick mix').click()");
            await Task.Delay(160);
            if(await browser.ExecuteScriptAsync("document.querySelectorAll('.mix-picks>div').length===2")!="true")throw new IOException("Mix did not exclude the current queue.");
            await browser.ExecuteScriptAsync("(()=>{let e=document.querySelector('[aria-label=\"Mix minutes\"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'61');e.dispatchEvent(new Event('input',{bubbles:true}));})()");
            await Task.Delay(140);
            await browser.ExecuteScriptAsync("document.querySelector('.mix-dialog footer .primary').click()");
            await Task.Delay(320);
            var afterMix=window.queue.Items.Cast<GameRule>().ToArray();
            if(afterMix.Length!=4 || afterMix[2].Minutes!=31 || afterMix[3].Minutes!=30 || afterMix.Select(g=>g.Id).Distinct().Count()!=4)throw new IOException("Timed mix did not add two unique games with exact minutes.");
            await browser.ExecuteScriptAsync("window.chrome.webview.postMessage({op:'undo'})");
            await Task.Delay(180);
            if(window.queue.Items.Count!=2)throw new IOException("Timed mix did not undo atomically.");
            int beforeInvalid=window.queueRevision;
            await browser.ExecuteScriptAsync("window.chrome.webview.postMessage({op:'mix',ids:['103|c.exe','103|c.exe'],minutes:60,revision:"+beforeInvalid+"})");
            await Task.Delay(180);
            if(window.queue.Items.Count!=2||window.queueRevision!=beforeInvalid)throw new IOException("Duplicate mix was not rejected atomically.");
            await browser.ExecuteScriptAsync("window.chrome.webview.postMessage({op:'insert',id:'103|c.exe',at:1,minutes:23,activeId:'',revision:"+window.queueRevision+"})");
            await Task.Delay(180);
            if(window.queue.Items.Count!=3 || ((GameRule)window.queue.Items[1]).Id!="103" || ((GameRule)window.queue.Items[1]).Minutes!=23 || window.redoQueue.Count!=0)throw new IOException("Positioned insertion regression.");
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Studio\"]').click()");
            await Task.Delay(180);
            if(await browser.ExecuteScriptAsync("Boolean(document.querySelector('.pageStudio .heroart') && document.querySelectorAll('.widgetqueue .wrow').length===3)")!="true")throw new IOException("Studio queue and cover regression.");
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Session status\"]').click()");
            await Task.Delay(120);
            await browser.ExecuteScriptAsync("Array.from(document.querySelectorAll('.versionBox button')).find(b=>b.textContent.trim()==='Classic studio').click()");
            await Task.Delay(200);
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Undo queue change\"]').click()");
            await Task.Delay(200);
            if(window.queue.Items.Count!=2 || ((GameRule)window.queue.Items[1]).Id!="102")throw new IOException("Studio undo regression.");
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Redo queue change\"]').click()");
            await Task.Delay(220);
            if(window.queue.Items.Count!=3 || ((GameRule)window.queue.Items[1]).Id!="103")throw new IOException("Studio redo regression.");
            await browser.ExecuteScriptAsync("window.chrome.webview.postMessage({op:'insert',id:'104|d.exe',at:1,minutes:23,activeId:'',revision:"+beforeInvalid+"})");
            await Task.Delay(140);
            if(window.queue.Items.Count!=3)throw new IOException("Stale drop should have been rejected.");
            await browser.ExecuteScriptAsync("window.chrome.webview.postMessage({op:'rotateFrom',id:'not-a-catalogue-id',activeId:'',revision:"+window.queueRevision+"})");
            await Task.Delay(160);
            if(window.rotation!=null || window.session!=null)throw new IOException("Out-of-queue playback was accepted.");
            await browser.ExecuteScriptAsync("window.chrome.webview.postMessage({op:'rotateFrom',id:'103|c.exe',activeId:'',revision:"+window.queueRevision+"})");
            await Task.Delay(180);
            if(window.rotation?.Current.Id!="103" || window.session!=null)throw new IOException("Selected queue start failed.");
            await browser.ExecuteScriptAsync("window.chrome.webview.postMessage({op:'stop'})");
            await Task.Delay(180);
            var originalSize=window.Size;
            bool wasPinned=window.TopMost;
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Mini player\"]').click()");
            await Task.Delay(400);
            if(!window.miniPlayer || !window.TopMost || window.Width>=originalSize.Width || await browser.ExecuteScriptAsync("Boolean(document.querySelector('.mini-player'))")!="true")throw new IOException("Mini player window did not open.");
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Unpin window\"]').click()");
            await Task.Delay(150);
            if(window.TopMost)throw new IOException("Mini player could not be unpinned.");
            await browser.ExecuteScriptAsync("document.querySelector('[aria-label=\"Expand player\"]').click()");
            await Task.Delay(350);
            if(window.miniPlayer || window.Size!=originalSize || window.TopMost!=wasPinned || window.queue.Items.Count!=3)throw new IOException("Window or queue was not restored.");
            await browser.ExecuteScriptAsync("window.chrome.webview.postMessage({op:'planGames',ids:['103|c.exe','104|d.exe'],minutes:61,revision:"+window.queueRevision+"})");
            await Task.Delay(240);
            if(window.queue.Items.Count!=2||((GameRule)window.queue.Items[0]).Minutes!=31||((GameRule)window.queue.Items[1]).Minutes!=30||window.state.RandomDurations)throw new IOException("Smart rotation did not fit time.");
            await browser.ExecuteScriptAsync("window.chrome.webview.postMessage({op:'planGames',ids:['103|c.exe','103|c.exe'],minutes:120,revision:"+window.queueRevision+"})");
            await Task.Delay(180);
            if(window.queue.Items.Count!=2||((GameRule)window.queue.Items[0]).Minutes!=31)throw new IOException("Duplicate smart rotation was accepted.");
            window.StartRotation(true,planOnly:true);
            window.rotation.Resume(DateTime.UtcNow,TimeSpan.FromSeconds(73));
            window.offered=new Checkpoint{timed=true,remaining=73,key="103|c.exe",queueKey=window.QueueSignature(),policy="off"};
            window.StopAll();window.RecoverRun(false);
            if(!window.manualPaused||window.suspendedRule?.Id!="103"||window.suspendedRemaining.TotalSeconds!=73||window.session!=null)throw new IOException("Checkpoint recovery failed.");
            window.StopAll();
            var transferTest=new Snapshot{format="Activity-7-backup",preferences=new Preferences{Queue=window.queue.Items.Cast<GameRule>().ToList()},notes=NotesStore.Read(),library="{}"};
            var restored=BackupJson().Deserialize<Snapshot>(BackupJson().Serialize(transferTest));
            window.ValidateRestore(restored.preferences);NotesStore.CheckedJson(restored.notes);
            if(restored.notes.Count!=3||restored.preferences.Queue.Count!=2)throw new IOException("Backup round trip lost data.");
            bool invalidRefused=false;
            restored.preferences.Queue[0].Path="unknown.exe";
            try{window.ValidateRestore(restored.preferences);}catch(InvalidDataException){invalidRefused=true;}
            if(!invalidRefused)throw new IOException("Backup accepted an unknown game rule.");
            result="PASS: Settings credit, smart plan fitting, duplicate refusal, paused recovery, backup validation and unknown rule rejection. Actual WebView2 beta update check against isolated Git, player, navigation, preview preset, cover save, dock, Player queue move and undo, selected start, unknown ID rejection, Studio, Theater, mini player, unpin/restore, insertion, redo, stale rejection, timeline, timed mix, atomic undo, duplicate rejection, rotation start/stop command and plan construction (no worker launched), profiles, consecutive distinct notes, editing and Save as new, plus existing dashboard/theme tests.";exit=0;
        }catch(Exception ex){result="FAIL: "+ex.Message;}finally{window.Close();}};Application.Run(window);}File.WriteAllText(report,result+Environment.NewLine);return exit;}
    private void SendNotes(string message=null,string savedId=null){try{PostWeb(new{type="notes",notes=NotesStore.Read(),message,savedId});}catch(Exception ex){PostWeb(new{type="notesError",message=ex.Message});}}
    private void PostWeb(object msg){if(!webReady||closing||web==null||web.CoreWebView2==null)return;try{web.CoreWebView2.PostWebMessageAsJson(wire.Serialize(msg));}catch(Exception ex){LocalStore.Log("web-message-error",ex.Message);}}
    private string WebId(GameRule r){return r==null?null:RuleKey(r);}
    private GameRule WebRule(string id){return all.FirstOrDefault(g=>WebId(g)==id)??queue.Items.Cast<GameRule>().FirstOrDefault(g=>WebId(g)==id);}
    private object WebGame(GameRule g){return new {id=WebId(g),appId=g.Id,name=g.Name,path=g.Path,artSource=LocalStore.HasArtwork(g),safeRule=Catalogue.SafePath(g.Path)!=null,aliases=g.Aliases,genre=Info(g).Genre,publisher=Info(g).Publisher,year=Info(g).Year,critic=Info(g).CriticScore,seller=Seller(g).Rank,installed=g.SteamId!=null&&installedSteam.Contains(g.SteamId),free=Info(g).Free,single=Info(g).Single,multi=Info(g).Multi,rank=Chart(g).Rank,trend=Chart(g).Previous>0?Chart(g).Previous-Chart(g).Rank:0,steamId=g.SteamId,status=Compatibility(g)};}
    private IEnumerable<GameRule> WebRules(){return all.Concat(queue.Items.Cast<GameRule>()).Concat(session==null?new GameRule[0]:new[]{session.Rule}).Concat(suspendedRule==null?new GameRule[0]:new[]{suspendedRule}).GroupBy(WebId).Select(g=>g.First());}
    private void SendCatalogue(){if(!webReady)return;sentCatalogue=all;catalogueDirty=true;PostWeb(new {type="catalogue",games=WebRules().Select(WebGame).ToArray(),metadataStatus=discoveryStatus,chartUtc=Metadata.ChartUtc});}
    private static readonly string BuildVersion =
        typeof(MainWindow).Assembly.GetCustomAttributes(typeof(System.Reflection.AssemblyInformationalVersionAttribute),false)
        .OfType<System.Reflection.AssemblyInformationalVersionAttribute>().First().InformationalVersion.Split('+')[0];
    private string cachedInstalledVersion;
    private string InstalledVersion(){if(cachedInstalledVersion!=null)return cachedInstalledVersion;return cachedInstalledVersion=ReadInstalledVersion();}
    private string ReadInstalledVersion(){
        if(LocalStore.TestMode)return BuildVersion;
        try{
            var root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),@"Activity\LocalUpdates");
            var f=Path.Combine(root,"active.json");if(!File.Exists(f)||new FileInfo(f).Length>65536)return BuildVersion;
            var data=wire.Deserialize<Dictionary<string,object>>(File.ReadAllText(f));
            var entry=data["active"] as Dictionary<string,object>;
            if(entry!=null&&String.Equals(Path.GetFileName(AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar,Path.AltDirectorySeparatorChar)),TextArg(entry,"directory"),StringComparison.OrdinalIgnoreCase))return TextArg(entry,"version");
        }catch{}
        return BuildVersion;
    }
    private long lastHistoryRevision = -1;
    private (bool Active, bool Paused, bool Rotation, bool Finished, string Rule) lastMode;
    private DateTime lastReportDay;
    private bool catalogueDirty = true;
    private int queueRevision;
    private bool CanRestoreQueue(List<QueueSnapshot> stack){
        if(stack.Count==0)return false;
        if(rotation==null)return true;
        int i=ActiveQueueIndex();
        var before=stack.Last().Items;
        return i>=0 && i<before.Length && WebId(before[i])==WebId(rotation.Current);
    }
    private void SendWebState(bool tickOnly=false){if(!webReady||closing||!Visible||WindowState==FormWindowState.Minimized)return;RequestResourceSample();if(sentCatalogue!=all)SendCatalogue();
        var active=session!=null&&session.Running;var rule=active?session.Rule:suspendedRule;
        double? mem=null,cpu=null;int elapsed=0;int? remaining=null;int duration=rotation==null?0:(int)rotation.Duration.TotalSeconds;
        if(active){elapsed=(int)Math.Max(0,(DateTime.UtcNow-session.Started.ToUniversalTime()).TotalSeconds);try{session.Process.Refresh();mem=session.Process.PrivateMemorySize64/1048576.0;cpu=session.Process.TotalProcessorTime.TotalSeconds;}catch{}}
        if(rotation!=null){remaining=(int)Math.Max(0,Math.Ceiling((suspendedRule==null?rotation.DueUtc-DateTime.UtcNow:suspendedRemaining).TotalSeconds));elapsed=Math.Max(0,duration-remaining.Value);}
        if(!active && suspendedRule!=null && rotation==null)elapsed=(int)Math.Max(0,suspendedSoloSeconds);
        DateTime today=DateTime.Now.Date;
        // Timer ticks must not sort the catalogue and transfer up to 5000 records every second.
        var mode=(active,suspendedRule!=null,rotation!=null,queueFinished,WebId(rule));
        if(tickOnly && mode==lastMode && !catalogueDirty && lastReportDay==today && lastHistoryRevision==historyRevision){
            PostWeb(new {type="state",state=new {elapsed,remaining,memory=mem,cpu,manualPaused,
                monitorKnown,monitorDetail,lastMonitor,realGame,realGamePath,realGamePid,cleanupBlocked,saveError,
                discord=monitorKnown?(bool?)discordPresent:null,metadataStatus=discoveryStatus,metadataBusy=discoveryBusy,
                indexing=indexAll,catalogueStatus=catalogStatus.Text}});
            return;
        }
        lastMode=mode; lastHistoryRevision=historyRevision; lastReportDay=today; catalogueDirty=false;
        var days=Enumerable.Range(0,7).Select(i=>today.AddDays(i-6)).ToArray();var recent=state.History.Where(h=>h.EndedUtc.HasValue&&h.EndedUtc.Value>=h.StartedUtc&&h.EndedUtc.Value.ToLocalTime()>=days[0]).ToArray();
        var hours=days.Select(day=>recent.Sum(h=>Math.Max(0,((h.EndedUtc.Value.ToLocalTime()<day.AddDays(1)?h.EndedUtc.Value.ToLocalTime():day.AddDays(1))-(h.StartedUtc.ToLocalTime()>day?h.StartedUtc.ToLocalTime():day)).TotalHours))).ToArray();
        var savedQueue=queue.Items.Cast<GameRule>().ToArray();
        var future=savedQueue.AsEnumerable();
        if(rotation!=null){
            int currentIndex=Array.FindIndex(savedQueue,g=>WebId(g)==WebId(rotation.Current));
            if(stopPolicy=="game")future=Enumerable.Empty<GameRule>();
            else if(currentIndex>=0){
                future=savedQueue.Skip(currentIndex+1);
                if(loopQueue.Checked && stopPolicy!="cycle")future=future.Concat(savedQueue.Take(currentIndex));
            }
        }
        var lookup=all.GroupBy(g=>g.Id).ToDictionary(g=>g.Key,g=>WebId(g.First()));
        var records=state.History.Take(5000).Select(h=>new {appId=h.Id,id=h.Id!=null&&lookup.ContainsKey(h.Id)?lookup[h.Id]:"history:"+h.Id,name=h.Name,start=h.StartedUtc.ToLocalTime().ToString("yyyy-MM-dd HH:mm",System.Globalization.CultureInfo.InvariantCulture),started=h.StartedUtc.ToUniversalTime().ToString("o"),ended=h.EndedUtc?.ToUniversalTime().ToString("o"),hours=h.EndedUtc.HasValue?(double?)Math.Max(0,(h.EndedUtc.Value-h.StartedUtc).TotalHours):null,result=h.Result}).ToArray();
        PostWeb(new {type="state",state=new {stopPolicy,stopAtUtc=stopAtUtc.HasValue?(long?)new DateTimeOffset(stopAtUtc.Value).ToUnixTimeMilliseconds():null,endedByTimer,queueRevision,cleanupBlocked,saveError,running=active||suspendedRule!=null,paused=suspendedRule!=null,manualPaused,current=WebId(rule),elapsed,duration,remaining,rotation=rotation!=null,memory=mem,cpu,queue=queue.Items.Cast<GameRule>().Select(g=>new {id=WebId(g),minutes=g.Minutes>0?g.Minutes:(int)minutes.Value,locked=g.DurationLocked}).ToArray(),queueFinished,resourceSeconds=state.ResourceSeconds,extendedSensors=state.ExtendedSensors,appVersion=InstalledVersion(),windowMaximized=WindowState==FormWindowState.Maximized,randomDurations=state.RandomDurations,randomMin=state.RandomMin,randomMax=state.RandomMax,rerollDurations=state.RerollDurations,upcoming=future.Select(g=>new {id=WebId(g),minutes=g.Minutes>0?g.Minutes:(int)minutes.Value}).ToArray(),favorites=WebRules().Where(g=>state.Favorites.Contains(g.Id)).Select(WebId).ToArray(),repeat=loopQueue.Checked,defaultMinutes=(int)minutes.Value,discord=monitorKnown?(bool?)discordPresent:null,realGame,monitorKnown,monitorDetail,lastMonitor,realGamePath,realGamePid,metadataStatus=discoveryStatus,chartUtc=Metadata.ChartUtc,metadataBusy=discoveryBusy,indexing=indexAll,profiles=state.Profiles.Keys.OrderBy(x=>x).ToArray(),profileDetails=state.Profiles.Where(x=>x.Value!=null).OrderBy(x=>x.Key).Select(x=>{state.DurationProfiles.TryGetValue(x.Key,out var opt);return new {name=x.Key,count=x.Value.Count,minutes=x.Value.Where(g=>g!=null).Sum(g=>g.Minutes>0?g.Minutes:(opt?.DefaultMinutes??(int)minutes.Value)),locked=x.Value.Count(g=>g!=null&&g.DurationLocked),titles=x.Value.Where(g=>g!=null).Take(5).Select(g=>g.Name).ToArray(),repeat=opt?.Repeat,random=opt?.Enabled};}).ToArray(),canUndo=CanRestoreQueue(undoQueue),canRedo=CanRestoreQueue(redoQueue),activeQueueId=rotation==null?null:WebId(rotation.Current),catalogueStatus=catalogStatus.Text,settings=new {tray=state.Tray,discord=state.PauseWithoutDiscord,real=state.PauseForGames,recovery=state.Recover},records,stats=new {hours=hours.Sum(),titles=recent.Select(h=>h.Id).Distinct().Count(),sessions=recent.Length,days=hours,labels=days.Select(d=>d.ToString("ddd")).ToArray()}}});
    }
    private static string TextArg(Dictionary<string,object> m,string key){object v;return m.TryGetValue(key,out v)&&v is string?(string)v:"";}
    private static int IntArg(Dictionary<string,object> m,string key){object v;if(!m.TryGetValue(key,out v)||!(v is int))throw new ArgumentException("Invalid integer: "+key);return (int)v;}
    private static bool BoolArg(Dictionary<string,object> m,string key){object v;if(!m.TryGetValue(key,out v)||!(v is bool))throw new ArgumentException("Invalid boolean: "+key);return (bool)v;}
    private int QueueIndex(Dictionary<string,object> m,string key){int i=IntArg(m,key);if(i<0||i>=queue.Items.Count)throw new ArgumentException("Invalid queue position.");return i;}
    private void SendCatalogueIfQueueChanged(){var ids=new HashSet<string>(all.Select(WebId));if(queue.Items.Cast<GameRule>().Any(g=>!ids.Contains(WebId(g))))SendCatalogue();}
        private void PauseManual(){if(suspendedRule!=null){if(!manualPaused)throw new InvalidOperationException("Paused by environment monitor; it resumes when conditions clear.");manualPaused=false;resumeAfter=null;return;}if(session==null||!session.Running)throw new InvalidOperationException("No active session.");var r=session.Rule;var remain=rotation==null?TimeSpan.Zero:rotation.DueUtc-DateTime.UtcNow;endReason="Paused by user";var seconds=(DateTime.UtcNow-session.Started.ToUniversalTime()).TotalSeconds;if(StopSession()){suspendedSoloSeconds=seconds;suspendedRule=r;suspendedRemaining=remain>TimeSpan.Zero?remain:TimeSpan.Zero;manualPaused=true;}}
    private async void SendArtwork(string id){if(!artworkInFlight.Add(id))return;try{var rule=WebRule(id);if(rule==null||!LocalStore.HasArtwork(rule)){PostWeb(new {type="art",id,url=""});return;}await artworkSlots.WaitAsync();string path=null;try{path=await Task.Run(()=>LocalStore.ArtworkPath(rule));}finally{artworkSlots.Release();}PostWeb(new {type="art",id,url=path==null?"":"https://gal-art.local/"+Uri.EscapeDataString(Path.GetFileName(path))});}catch(Exception ex){LocalStore.Log("artwork-error",ex.Message);PostWeb(new {type="art",id,url=""});}finally{artworkInFlight.Remove(id);}}
    private void OnWebMessage(object sender,CoreWebView2WebMessageReceivedEventArgs e){if(e.Source!=WebOrigin+"index.html"||closing)return;try{string raw=e.WebMessageAsJson;if(raw.Length>262144)throw new ArgumentException("Message too large.");var m=wire.Deserialize<Dictionary<string,object>>(raw);var op=TextArg(m,"op");var id=TextArg(m,"id");GameRule rule=null;if(new[]{"start","favorite","add","compat"}.Contains(op)){rule=WebRule(id);if(rule==null)throw new ArgumentException("Unknown catalogue rule.");}TimeSpan oldDuration=rotation==null?TimeSpan.Zero:rotation.Duration; bool queueChanged=false; string profileResult=null;
        if(m.ContainsKey("revision") && IntArg(m,"revision")!=queueRevision)
            throw new InvalidOperationException("The queue changed. Review it and try again.");
        switch(op){
        case "windowTheme":ApplyWindowTheme(BoolArg(m,"dark"),BoolArg(m,"integrated"),TextArg(m,"caption"),TextArg(m,"foreground"));return;
        case "windowCommand":WindowCommand(TextArg(m,"action"));return;
        case "checkUpdates":_ = CheckUpdatesAsync(TextArg(m,"channel"));return;
        case "reviewUpdate":ReviewUpdate(TextArg(m,"channel"));return;
        case "ready":webReady=true;SendCatalogue();ScanInstalled();SignalWhenRendered();SendNotes();OfferRun();break;
        case "planGames":PlanGames(m);queueChanged=true;break;
        case "checkpoint":RecoverRun(BoolArg(m,"discard"));break;
        case "backup":case "restoreBackup":Transfer(op=="restoreBackup",TextArg(m,"library"));return;
        case "art":SendArtwork(id);return;
        case "refresh":RefreshCatalogue();break;
        case "metadata":RefreshDiscovery(false);break;
        case "indexMetadata":if(!discoveryBusy){indexAll=true;RefreshDiscovery(false);}break;
        case "stopMetadata":stopIndex=true;break;
        case "charts":RefreshDiscovery(true);break;
        case "installed":ScanInstalled();break;
        case "scan":if(!monitoring)ScanEnvironment();break;
        case "start":if(session!=null||rotation!=null||suspendedRule!=null)throw new InvalidOperationException("Stop the current activity first.");ClearSessionTimer();queueFinished=false;recoveryAttempts=0;session=Launch(rule);queueRevision++;break;
        case "rotateFrom":
        case "jump":{
            if(!m.ContainsKey("revision")||TextArg(m,"activeId")!=(rotation==null?"":WebId(rotation.Current)))
                throw new InvalidOperationException("The queue changed. Choose the game again.");
            // This command can only select an existing queue entry. No file path comes from the UI.
            var target=queue.Items.Cast<GameRule>().FirstOrDefault(g=>WebId(g)==id);
            if(target==null)throw new InvalidOperationException("That game is no longer in the queue.");
            if(op=="rotateFrom"){
                StartRotation(true,planOnly:LocalStore.TestMode,firstId:target.Id);
                queueRevision++;
            }else{
                if(rotation==null || suspendedRule!=null || session==null || !session.Running || switching || cleanupBlocked)
                    throw new InvalidOperationException("Resume rotation before switching games.");
                if(stopPolicy=="game" || (stopPolicy=="cycle"&&ActiveQueueIndex()==queue.Items.Count-1))
                    throw new InvalidOperationException("Cancel the session timer before switching games.");
                if(target.Id!=rotation.Current.Id)SwitchGame(target.Id);
            }
            break;
        }
        case "sessionTimer":{
            string policy=TextArg(m,"mode");
            if(policy!="off"&&(!m.ContainsKey("revision")||TextArg(m,"id")!=WebId(session?.Rule??suspendedRule)))
                throw new InvalidOperationException("The session changed. Check the timer again.");
            SetSessionTimer(policy,policy=="after"?IntArg(m,"minutes"):0);
            break;
        }
        case "rotate":StartRotation(true,planOnly:LocalStore.TestMode);queueRevision++;break;
        case "stop":manualPaused=false;StopAll();queueRevision++;break;
        case "pause":PauseManual();break;
        case "minimize":WorkerWindow(6);break;
        case "restore":WorkerWindow(9);break;
        case "next":if(rotation==null||suspendedRule!=null)throw new InvalidOperationException("No running rotation.");SwitchGame();break;
        case "favorite":if(!state.Favorites.Remove(rule.Id))state.Favorites.Add(rule.Id);break;
        case "compat":var response=MessageBox.Show(this,"Did you independently observe this exact title in Discord?\nYes = Confirmed, No = Failed, Cancel = no change.","Compatibility",MessageBoxButtons.YesNoCancel);if(response!=DialogResult.Cancel){state.Compatibility[RuleKey(rule)]=response==DialogResult.Yes?"Confirmed":"Failed";SendCatalogue();}break;
        case "add":AppendIds(new[]{id},0);queueChanged=true;break;
        case "insert":{
            if(!m.ContainsKey("revision") || TextArg(m,"activeId")!=(rotation==null?"":WebId(rotation.Current)))
                throw new InvalidOperationException("The active game changed. Try the drop again.");
            int position=IntArg(m,"at"),length=IntArg(m,"minutes");
            if(position<0 || position>queue.Items.Count || position<=ActiveQueueIndex())
                throw new ArgumentException("Choose an upcoming queue position.");
            if(length<1 || length>1440)throw new ArgumentException("Choose 1–1440 minutes.");
            // Resolve the host catalogue ID and validate capacity before recording a single undo.
            AppendIds(new[]{id},length);
            int last=queue.Items.Count-1;
            if(position!=last){
                var insertion=queue.Items[last];
                queue.Items.RemoveAt(last);queue.Items.Insert(position,insertion);
            }
            queueChanged=true;break;
        }
        case "mix":
            if(!m.ContainsKey("revision")) throw new ArgumentException("Missing queue revision.");
            AppendIds(IdArgs(m),0,IntArg(m,"minutes"));
            queueChanged=true;
            break;
        case "addMany":int bulkDuration=IntArg(m,"minutes");if(bulkDuration<1||bulkDuration>1440)throw new ArgumentException("Duration must be 1–1440 minutes.");AppendIds(IdArgs(m),bulkDuration);queueChanged=true;break;
        case "remove":int rm=QueueIndex(m,"index");if(rm==ActiveQueueIndex()){if(MessageBox.Show(this,"Removing the active title stops the current rotation. Continue?","Remove active title",MessageBoxButtons.YesNo)!=DialogResult.Yes)break;StopAll();if(session!=null||cleanupBlocked)throw new InvalidOperationException("Current worker could not be stopped.");}RememberQueue();queue.Items.RemoveAt(rm);queueChanged=true;break;
        case "clear":RememberQueue();if(rotation==null)queue.Items.Clear();else ReplaceQueue(new[]{rotation.Current});queueChanged=true;break;
        case "reorder":int from=QueueIndex(m,"from"),to=QueueIndex(m,"to");int activeIndex=ActiveQueueIndex();if(activeIndex>=0&&(from<=activeIndex||to<=activeIndex))throw new InvalidOperationException("Reorder upcoming games only while rotating.");RememberQueue();var item=queue.Items[from];queue.Items.RemoveAt(from);queue.Items.Insert(to,item);queueChanged=true;break;
        case "extendedSensors":state.ExtendedSensors=BoolArg(m,"value");break;
        case "resourceInterval":int seconds=IntArg(m,"seconds");if(seconds!=1&&seconds!=2&&seconds!=5)throw new ArgumentException("Supported sensor refresh intervals: 1, 2, 5 seconds.");state.ResourceSeconds=seconds;break;
        case "randomConfig":int rmin=IntArg(m,"min"),rmax=IntArg(m,"max");if(rmin<1||rmax>1440||rmin>rmax)throw new ArgumentException("Invalid random duration range.");bool enabled=BoolArg(m,"enabled"),reroll=BoolArg(m,"reroll");
            if(rmin!=state.RandomMin || rmax!=state.RandomMax || enabled!=state.RandomDurations || reroll!=state.RerollDurations){
                RememberQueue(true);
                state.RandomMin=rmin;state.RandomMax=rmax;state.RandomDurations=enabled;state.RerollDurations=reroll;
                queueChanged=true;
            }
            break;
        case "randomDurations":int lo=IntArg(m,"min"),hi=IntArg(m,"max");if(lo<1||hi>1440||lo>hi)throw new ArgumentException("Invalid random duration range.");var targets=new HashSet<string>(IdArgs(m));RememberQueue();RandomizeDurations(ActiveQueueIndex()+1,targets.Count==0?null:targets,lo,hi);queueChanged=true;break;
        case "fitQueue":{
            if(TextArg(m,"activeId")!=(rotation==null?"":WebId(rotation.Current)) || !m.ContainsKey("revision"))
                throw new InvalidOperationException("The current game changed. Review the budget again.");
            if(rotation==null && state.RandomDurations)
                throw new InvalidOperationException("Turn off randomize on start before planning a fixed budget.");
            var planned=QueuePlanner.Fit(queue.Items.Cast<GameRule>().ToArray(),ActiveQueueIndex()+1,IntArg(m,"minutes"),(int)minutes.Value);
            RememberQueue();ReplaceQueue(planned);queueChanged=true;break;
        }
        case "durationLock":{
            var entry=(GameRule)queue.Items[QueueIndex(m,"index")];bool locked=BoolArg(m,"value");
            RememberQueue();
            if(locked && entry.Minutes==0)entry.Minutes=(int)minutes.Value;
            entry.DurationLocked=locked;queueChanged=true;break;
        }
        case "duration":int n=IntArg(m,"minutes");if(n<1||n>1440)throw new ArgumentException("Duration must be 1–1440 minutes.");var durationGame=(GameRule)queue.Items[QueueIndex(m,"index")];RememberQueue();durationGame.Minutes=n;queueChanged=true;break;
        case "bulkDuration":int bd=IntArg(m,"minutes");if(bd<1||bd>1440)throw new ArgumentException("Duration must be 1–1440 minutes.");var selected=new HashSet<string>(IdArgs(m));
            var edits=queue.Items.Cast<GameRule>().Skip(ActiveQueueIndex()+1).Where(g=>!g.DurationLocked&&selected.Contains(WebId(g))).ToArray();
            if(edits.Length==0)throw new InvalidOperationException("Select unlocked upcoming games.");
            RememberQueue();foreach(var g in edits)g.Minutes=bd;queueChanged=true;break;
        case "default":int d=IntArg(m,"minutes");if(d<1||d>1440)throw new ArgumentException("Duration must be 1–1440 minutes.");if(minutes.Value!=d){RememberQueue(true);minutes.Value=d;queueChanged=true;}break;
        case "repeat":bool newRepeat=BoolArg(m,"value");RememberQueue(true);loopQueue.Checked=newRepeat;queueChanged=true;break;
        case "shuffle":var items=queue.Items.Cast<GameRule>().ToArray();int begin=ActiveQueueIndex()+1;var rng=new Random();RememberQueue();for(int i=items.Length-1;i>begin;i--){int j=rng.Next(begin,i+1);var tmp=items[i];items[i]=items[j];items[j]=tmp;}ReplaceQueue(items);queueChanged=true;break;
        case "undo":case "redo":TravelQueue(op=="redo");queueChanged=true;break;
        case "saveProfile":ProfileManager.Save(state,TextArg(m,"name"),queue.Items.Cast<GameRule>(),CurrentQueueOptions(),BoolArg(m,"overwrite"));profileResult="Saved queue";break;
        case "loadProfile":if(rotation!=null)throw new InvalidOperationException("Stop rotation before replacing it with a profile.");string loadKey=ProfileManager.Find(state,TextArg(m,"name"))??throw new ArgumentException("Unknown profile");RememberQueue(true);ReplaceQueue(state.Profiles[loadKey]);if(state.DurationProfiles.TryGetValue(loadKey,out var dp))RestoreQueueOptions(dp);queueChanged=true;profileResult="Loaded "+loadKey;break;
        case "renameProfile":ProfileManager.Rename(state,TextArg(m,"name"),TextArg(m,"newName"));profileResult="Renamed profile";break;
        case "deleteProfile":ProfileManager.Delete(state,TextArg(m,"name"));profileResult="Deleted saved queue";break;
        case "notesRead":SendNotes();return;
        case "notesCreate":if(!String.IsNullOrEmpty(TextArg(m,"id")))throw new ArgumentException("New notes must not contain an existing ID.");NotesStore.Create(TextArg(m,"title"),TextArg(m,"body"),TextArg(m,"kind"),BoolArg(m,"resolved"));SendNotes("Note added");return;
        case "notesUpdate":string savedNoteId=NotesStore.Update(TextArg(m,"id"),TextArg(m,"title"),TextArg(m,"body"),TextArg(m,"kind"),BoolArg(m,"resolved"));SendNotes("Note updated",savedNoteId);return;
        case "notesDelete":NotesStore.Delete(TextArg(m,"id"));SendNotes("Note deleted");return;
        case "setting":bool v=BoolArg(m,"value");switch(TextArg(m,"key")){case "tray":trayOnMinimize.Checked=v;break;case "real":state.PauseForGames=v;break;case "discord":state.PauseWithoutDiscord=v;break;case "recovery":state.Recover=v;break;default:throw new ArgumentException("Unsupported setting.");}break;
        default:throw new ArgumentException("Unknown command: "+op);}
        if(queueChanged){queueRevision++;if(rotation==null)queueFinished=false;ApplyQueueEdit(oldDuration);SendCatalogueIfQueueChanged();}SaveState(profileResult!=null);UpdateSession();UpdateRotationUI();TrackRun(true);SendWebState();
        if(profileResult!=null)PostWeb(new{type="profileResult",message=profileResult});
        if(op=="planGames" || op=="addMany" || op=="fitQueue" || op=="mix" || op=="insert")PostWeb(new{type="queueResult",op,persisted=String.IsNullOrEmpty(saveError)});
    }catch(Exception ex){LocalStore.Log("bridge-error",ex.Message);PostWeb(new {type="error",message=ex.Message});SendWebState();}}
}
