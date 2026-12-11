import { RTK_COMPUTERS } from '../lib/rtk-computers.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../public/app.js', import.meta.url),'utf8');
const fn=source.slice(source.indexOf('async function refreshLiveDockZips('),source.indexOf('\nfunction showToast(',source.indexOf('async function refreshLiveDockZips(')));
async function refresh(rows,saved=[]) {
  const context=vm.createContext({structuredClone,rtkStatusRevision:0,pendingUnits:new Set(),NTRIP_STATUS_CHOICES:['Not recorded','Enabled','Disabled'], canEditDashboard:true, STATUS_CHOICES:['Active','Not active, survey completed','In progress','Down'],RTK_LOCAL_IP_BY_TOWER:{},shownLocks:new Set(),request:async()=>({rows}),towerPositionFromLowered:v=>v===true?'Lowered':v===false?'Raised':null,$:()=>({hidden:false}),render:()=>{}});
  vm.runInContext(source.slice(source.indexOf('const STATION_MAC_BY_TOWER'),source.indexOf('const RTK_LOCAL_IP_BY_TOWER'))+fn+';globalThis.refresh=refreshLiveDockZips;globalThis.readSites=()=>sites;',context);
  await context.refresh(saved,{},RTK_COMPUTERS);
  return JSON.parse(JSON.stringify(context.readSites()));
}

test('live IDs, tags, docks and ZIPs override old Waxahachie correction and saved labels', async()=>{
  const [tower]=await refresh([{TOWER_ID:'p2-tower-74',SITE_NAME:'US/DFW/Waxahachie/Walmart-0260',TOWER_RTK_TAGS:['zip rtk station'],DOCK_ID:'p2-dock-999',ZIP_ID:'p2-zip-999',IS_LOWERED:false}], [{id:'saved',towerId:'p2-tower-74',towerIds:['p2-tower-74','p2-tower-75'],towerName:'Old number',siteName:'Old site',tags:['old tag'],units:[]}]);
  assert.equal(tower.towerId,'p2-tower-74');
  assert.deepEqual(tower.towerIds,['p2-tower-74']);
  assert.equal(tower.towerName,'');
  assert.equal(tower.siteName,'US/DFW/Waxahachie/Walmart-0260');
  assert.deepEqual(tower.tags,['zip rtk station']);
  assert.deepEqual(tower.dockIds,['p2-dock-999']);
  assert.deepEqual(tower.zips,['p2-zip-999']);
});

test('newly tagged towers remain visible without docks; removed towers disappear',async()=>{
  const towers=await refresh([{TOWER_ID:'p2-tower-73',SITE_NAME:'US/DFW/Waxahachie/Walmart-0260',TOWER_RTK_TAGS:['polaris rtk station'],DOCK_ID:null,ZIP_ID:null,IS_LOWERED:null}], [{id:'old',towerId:'p2-tower-75',units:[]}]);
  assert.deepEqual(towers.map(t=>t.towerId),['p2-tower-73']);
  assert.deepEqual(towers[0].dockIds,[]);
  assert.equal(towers[0].towerPosition,'Choose');
});

test('one supplied computer name is shared by all towers at a site and Dallas stores stay distinct',async()=>{
 const rows=[['p2-tower-264','Anna','6963'],['p2-tower-265','Anna','6963'],['p2-tower-217','Dallas','2427'],['p2-tower-150','Dallas','2667']].map(([TOWER_ID,city,store])=>({TOWER_ID,SITE_NAME:'US/DFW/'+city+'/Walmart-'+store,TOWER_RTK_TAGS:['zip rtk station'],DOCK_ID:null,ZIP_ID:null,IS_LOWERED:null}));
 const towers=await refresh(rows);
 assert.deepEqual(towers.map(t=>t.rtkComputerName),['rtk-access-anna','rtk-access-anna','rtk-access-dfw2427','rtk-access-dfw2667']);
});

test('missing current telemetry clears old positions without copying a neighboring tower dock',async()=>{
 const towers=await refresh([
  {TOWER_ID:'p2-tower-264',SITE_NAME:'US/DFW/Anna/Walmart-6963',DOCK_ID:'p2-dock-476',IS_LOWERED:false,LOWERED_STATUS_TS:'2026-11-05T16:59:00Z'},
  {TOWER_ID:'p2-tower-265',SITE_NAME:'US/DFW/Anna/Walmart-6963',DOCK_ID:null,IS_LOWERED:null},
 ],[{id:'saved-265',towerId:'p2-tower-265',towerPosition:'Raised',units:[]}]);
 assert.deepEqual(towers[0].dockIds,['p2-dock-476']);assert.equal(towers[0].towerPosition,'Raised');
 assert.equal(towers[0].positionObservedAt,'2026-11-05T16:59:00.000Z');
 assert.deepEqual(towers[1].dockIds,[]);assert.equal(towers[1].towerPosition,'Choose');assert.equal(towers[1].positionObservedAt,null);
});

test('position follows the newest non-null reading across the towers own docks',async()=>{
 const [tower]=await refresh([
  {TOWER_ID:'p2-tower-264',SITE_NAME:'US/DFW/Anna/Walmart-6963',DOCK_ID:'p2-dock-476',IS_LOWERED:true,LOWERED_STATUS_TS:'2026-11-05T17:00:00Z'},
  {TOWER_ID:'p2-tower-264',SITE_NAME:'US/DFW/Anna/Walmart-6963',DOCK_ID:'p2-dock-478',IS_LOWERED:false,LOWERED_STATUS_TS:'2026-11-05T16:59:00Z'},
  {TOWER_ID:'p2-tower-264',SITE_NAME:'US/DFW/Anna/Walmart-6963',DOCK_ID:'p2-dock-479',IS_LOWERED:null},
 ]);
 assert.equal(tower.towerPosition,'Lowered');assert.equal(tower.positionObservedAt,'2026-11-05T17:00:00.000Z');
});
