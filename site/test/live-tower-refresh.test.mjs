import { RTK_COMPUTERS } from '../lib/rtk-computers.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../public/app.js', import.meta.url),'utf8');
const fn=source.slice(source.indexOf('async function refreshLiveDockZips('),source.indexOf('\nfunction showToast(',source.indexOf('async function refreshLiveDockZips(')));
async function refresh(rows,saved=[]) {
  const context=vm.createContext({structuredClone, canEditDashboard:true, STATUS_CHOICES:['Active','In progress','Down'],RTK_LOCAL_IP_BY_TOWER:{},shownLocks:new Set(),request:async()=>({rows}),towerPositionFromLowered:v=>v===true?'Lowered':v===false?'Raised':null,$:()=>({hidden:false}),render:()=>{}});
  vm.runInContext(fn+';globalThis.refresh=refreshLiveDockZips;globalThis.readSites=()=>sites;',context);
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
