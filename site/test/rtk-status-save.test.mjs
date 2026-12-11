import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const refreshFns=source.slice(source.indexOf('async function refresh()'),source.indexOf('\nfunction showToast(',source.indexOf('async function refresh()')));
const saveFn=source.slice(source.indexOf('async function saveStatus('),source.indexOf('async function saveLockCode('));
function harness(){
 let resolveDock,started;const dockStarted=new Promise(r=>started=r),dock=new Promise(r=>resolveDock=r);let stored='Active',fail=false;
 const site={id:'snowflake-unmatched-p2-tower-264',towerId:'p2-tower-264',siteName:'US/DFW/Anna/Walmart-6963',units:[{id:'unit-p2-tower-264-rtk',status:'Active'}]};
 const toasts=[];const ctx=vm.createContext({sites:[site],refreshInProgress:false,rtkStatusRevision:0,pendingUnits:new Set(),statusSaveErrors:new Map(),canEditDashboard:true,NTRIP_STATUS_CHOICES:['Not recorded','Enabled','Disabled'],STATUS_CHOICES:['Active','Not active, survey completed','In progress','Down'],RTK_LOCAL_IP_BY_TOWER:{},shownLocks:new Set(),structuredClone,render(){},closeStatusMenus(){},document:{querySelectorAll(){return []}},$(){return {hidden:false,classList:{add(){},remove(){}}}},showToast:(...a)=>toasts.push(a),refreshNtripRequests:async()=>{},refreshEditorAccess:async()=>{},refreshRtkHealth:async()=>{},towerPositionFromLowered:v=>v===false?'Raised':null,request:async(url,options={})=>{
  if(url==='/api/sites')return [];
  if(url==='/api/live-tower-overrides')return {canEdit:true,overrides:{'p2-tower-264':{rtkStatus:stored}}};
  if(url==='/api/rtk-dock-zips'){started();await dock;return {rows:[{TOWER_ID:'p2-tower-264',SITE_NAME:site.siteName,IS_LOWERED:false}]};}
  if(options.method==='PATCH'){if(fail)throw Error('Permission could not be verified.');stored=JSON.parse(options.body).rtkStatus;return {saved:true,rtkStatus:stored};}
  throw Error(url);
 }});vm.runInContext('const STATION_MAC_BY_TOWER={};'+refreshFns+';'+saveFn,ctx);return {ctx,toasts,site,dockStarted,resolveDock:()=>resolveDock(),stored:()=>stored,fail:()=>fail=true};
}
test('an older in-flight refresh cannot revert a successfully saved RTK status',async()=>{
 const h=harness();const refresh=h.ctx.refresh();await h.dockStarted;await h.ctx.saveStatus(h.site.id,h.site.units[0].id,'Down');assert.equal(h.stored(),'Down');h.resolveDock();await refresh;assert.equal(h.ctx.sites[0].units[0].status,'Down');
});
test('failed RTK saves restore the prior status and show an error',async()=>{
 const h=harness();h.fail();await h.ctx.saveStatus(h.site.id,h.site.units[0].id,'Down');assert.equal(h.site.units[0].status,'Active');assert.equal(h.toasts.at(-1)[1],true);assert.match(h.ctx.statusSaveErrors.get(h.site.towerId),/not confirmed saved/);
});

test('legacy save acknowledgements are verified in place with one read and no repeated write',async()=>{
 const h=harness();let writes=0,reads=0;
 h.ctx.request=async(url,options={})=>{
  if(options.method==='PATCH'){writes++;return {saved:true};}
  assert.equal(url,'/api/live-tower-overrides');reads++;
  return {overrides:{'p2-tower-264':{rtkStatus:'Down'}}};
 };
 await h.ctx.saveStatus(h.site.id,h.site.units[0].id,'Down');
 assert.equal(writes,1);assert.equal(reads,1);
 assert.equal(h.site.units[0].status,'Down');
 assert.equal(h.ctx.statusSaveErrors.size,0);
 assert.deepEqual(h.toasts.at(-1),['RTK status saved.']);
});

test('a read-back mismatch never reports an unconfirmed status as saved',async()=>{
 const h=harness();
 h.ctx.request=async(url,options={})=>options.method==='PATCH'?{saved:true}:{overrides:{'p2-tower-264':{rtkStatus:'Active'}}};
 await h.ctx.saveStatus(h.site.id,h.site.units[0].id,'Down');
 assert.equal(h.site.units[0].status,'Active');
 assert.match(h.ctx.statusSaveErrors.get(h.site.towerId),/not confirmed saved/);
});

test('refresh is skipped while an RTK save is pending',async()=>{
 const h=harness();h.ctx.pendingUnits.add(h.site.units[0].id);await h.ctx.refresh();assert.equal(h.ctx.refreshInProgress,false);assert.equal(h.ctx.sites[0],h.site);
});
test('NTRIP successful save never reports a failed cache update',async()=>{
 const site={id:'ennis',towerId:'p2-tower-191',siteName:'US/DFW/Ennis/Walmart-0286',ntripStatus:'Enabled'};const notices=[];
 const ctx=vm.createContext({sites:[site],canEditDashboard:true,NTRIP_STATUS_CHOICES:['Not recorded','Enabled','Disabled'],pendingNtripStatus:new Set(),isEnnisTower:()=>true,render(){},showToast:(...args)=>notices.push(args),request:async()=>({saved:true})});
 const fragment=source.slice(source.indexOf('async function saveNtripStatus('),source.indexOf("document.addEventListener('change'",source.indexOf('async function saveNtripStatus(')));vm.runInContext(fragment,ctx);await ctx.saveNtripStatus('ennis','Disabled');assert.equal(site.ntripStatus,'Disabled');assert.deepEqual(notices,[['NTRIP status updated.']]);
});
