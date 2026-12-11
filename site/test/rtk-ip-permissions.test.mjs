import { RTK_COMPUTERS } from '../lib/rtk-computers.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import net from 'node:net';
import ts from 'typescript';
import { DatabaseSync } from 'node:sqlite';
import { isDashboardEditor, dashboardAccessManagers } from '../lib/dashboard-access.ts';


const editorRequest=(body,origin='https://site.test')=>new Request('https://site.test/api/dashboard-editors',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});

test('group members add editors explicitly while old grants remain inactive and added editors cannot manage access',async()=>{
 const h=harness();try{
  assert.equal((await h.add(editorRequest({email:'new@flyzipline.com'}))).status,401);
  h.setUser('viewer@flyzipline.com');assert.equal((await h.editors()).status,403);assert.equal((await h.add(editorRequest({email:'new@flyzipline.com'}))).status,403);
  h.db.prepare('INSERT INTO dashboard_editor_grants (email,added_by,added_at) VALUES (?,?,?)').run('old.editor@flyzipline.com','hannah.shu@flyzipline.com',1);h.setUser('old.editor@flyzipline.com');assert.equal((await(await h.get()).json()).canEdit,false);assert.equal((await h.patch(request({rtkStatus:'Active'}),context)).status,403);
  h.setUser('hannah.shu@flyzipline.com');assert.equal((await(await h.editors()).json()).canManage,true);assert.deepEqual((await(await h.editors()).json()).editors,[]);
  assert.equal((await h.add(editorRequest({email:'new@flyzipline.com'},'https://evil.test'))).status,403);
  for(const body of [null,[],{email:'x@elsewhere.com'},{email:'new@flyzipline.com',role:'admin'}])assert.equal((await h.add(editorRequest(body))).status,400);
  assert.equal((await h.add(editorRequest({email:' NEW.EDITOR@FLYZIPLINE.COM '}))).status,200);
  h.setUser('new.editor@flyzipline.com');assert.equal((await(await h.get()).json()).canEdit,true);assert.equal((await h.patch(request({networkSwitch:'10'}),context)).status,200);assert.equal((await h.editors()).status,403);assert.equal((await h.add(editorRequest({email:'another@flyzipline.com'}))).status,403);
  assert.equal(h.db.prepare('SELECT active FROM dashboard_editor_grants WHERE email=?').get('old.editor@flyzipline.com').active,0);
  h.setUser('hannah.shu@flyzipline.com');await h.add(editorRequest({email:'old.editor@flyzipline.com'}));h.setUser('old.editor@flyzipline.com');assert.equal((await(await h.get()).json()).canEdit,true);
  h.setUser('hannah.shu@flyzipline.com');h.setGroupMembers([]);assert.equal((await h.add(editorRequest({email:'another@flyzipline.com'}))).status,403);
 }finally{h.db.close()}
});

function harness() {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(new URL('../drizzle/0000_young_harrier.sql', import.meta.url), 'utf8'));
  db.exec(fs.readFileSync(new URL('../drizzle/0004_editable_rtk_local_ip.sql', import.meta.url), 'utf8'));
  db.exec(fs.readFileSync(new URL('../drizzle/0005_editable_rtk_computer_name.sql', import.meta.url), 'utf8'));
  db.exec(fs.readFileSync(new URL('../drizzle/0010_dashboard_editor_grants.sql', import.meta.url), 'utf8'));
  db.exec(fs.readFileSync(new URL('../drizzle/0015_mature_proteus.sql', import.meta.url), 'utf8'));
  db.exec(fs.readFileSync(new URL('../drizzle/0016_certain_vampiro.sql', import.meta.url), 'utf8'));
  db.exec(fs.readFileSync(new URL('../drizzle/0017_breezy_calypso.sql', import.meta.url), 'utf8'));
  db.exec(fs.readFileSync(new URL('../drizzle/0018_station_mac_address.sql', import.meta.url), 'utf8'));
  let user;
  const groupMembers=new Set(['hannah.shu@flyzipline.com','gio.baena@flyzipline.com','evan.britton@flyzipline.com','johnny.axtell@flyzipline.com','pavani.tenneti@flyzipline.com','stephen.quinlan@flyzipline.com','tom.pooler@flyzipline.com']);
  const env = { DB: { prepare(sql) {
    const stmt = db.prepare(sql);
    const wrap=(args=[])=>({bind(...values){return wrap(values)},async run(){return stmt.run(...args)},async first(){return stmt.get(...args)||null},async all(){return {results:stmt.all(...args)}}});return wrap();
  } } };
  function load(path) {
    const exports = {};
    const source = ts.transpileModule(fs.readFileSync(new URL(path, import.meta.url),'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    vm.runInNewContext(source, { exports, Response, URL, Set, require(name) {
      if (name === 'cloudflare:workers') return {env};
      if (name === './ntrip-access') return {canConfirmNtrip:async email=>groupMembers.has(email?.trim().toLowerCase())};
      if (name === '@/app/chatgpt-auth') return {getChatGPTUser:async()=>user};
      if (name === '@/lib/rtk-computers') return {RTK_COMPUTERS};
      if (name === '@/lib/dashboard-access') return {isDashboardEditor,dashboardAccessManagers};
      if (name === '@/lib/dashboard-editors') return load('../lib/dashboard-editors.ts');
      if (name === 'node:net') return net;
      throw new Error('Unexpected import: '+name);
    } });
    return exports;
  }
  return {db, setGroupMembers(emails){groupMembers.clear();for(const email of emails)groupMembers.add(email)}, setUser(email) {user=email?{email}:null;}, patch:load('../app/api/live-tower-overrides/[towerId]/route.ts').PATCH,
    get:load('../app/api/live-tower-overrides/route.ts').GET,
    add:load('../app/api/dashboard-editors/route.ts').POST,
    editors:load('../app/api/dashboard-editors/route.ts').GET};
}

test('station MAC edits are authorized, validated, persisted and readable without exposing lock codes', async () => {
 const h=harness();try{
  h.setUser('viewer@example.com');assert.equal((await h.patch(request({stationMacAddress:'aa:bb:cc:dd:ee:ff'}),context)).status,403);
  h.setUser('hannah.shu@flyzipline.com');
  for(const invalid of [null,42,'aa:bb','GG:11:22:33:44:55','<script>'])assert.equal((await h.patch(request({stationMacAddress:invalid}),context)).status,400);
  await h.patch(request({rtkStatus:'Active',rtkLocalIp:'192.168.1.10',networkSwitch:'22'}),context);
  const result=await(await h.patch(request({stationMacAddress:' aa-bb-cc-dd-ee-ff '}),context)).json();
  assert.deepEqual(result,{saved:true,towerId:'p2-tower-265',stationMacAddress:'AA:BB:CC:DD:EE:FF'});
  const row=h.db.prepare('SELECT * FROM tower_overrides').get();
  assert.equal(row.station_mac_address,'AA:BB:CC:DD:EE:FF');assert.equal(row.rtk_status,'Active');assert.equal(row.rtk_local_ip,'192.168.1.10');assert.equal(row.network_switch,'22');
  h.setUser('viewer@example.com');const item=(await(await h.get()).json()).overrides['p2-tower-265'];assert.equal(item.stationMacAddress,'AA:BB:CC:DD:EE:FF');assert.equal(Object.hasOwn(item,'lockCode'),false);
  h.setUser('hannah.shu@flyzipline.com');await h.patch(request({stationMacAddress:''}),context);
  assert.equal((await(await h.get()).json()).overrides['p2-tower-265'].stationMacAddress,'');
 }finally{h.db.close();}
});

test('RTK status acknowledgements return the actual persisted value expected by the page', async () => {
  const h=harness();
  try {
    h.setUser('hannah.shu@flyzipline.com');
    for (const status of ['Active','In progress','Down','Not active, survey completed']) {
      const response=await h.patch(request({rtkStatus:status}),context);
      assert.equal(response.status,200);
      const result=await response.json();
      assert.equal(result.saved,true);
      assert.equal(result.rtkStatus,status);
      assert.equal(result.rtkStatus,h.db.prepare('SELECT rtk_status FROM tower_overrides WHERE tower_id=?').get('p2-tower-265').rtk_status);
      assert.equal(Object.hasOwn(result,'lockCode'),false);
    }
  } finally { h.db.close(); }
});
const context = {params:Promise.resolve({towerId:'p2-tower-265'})};
const request = (body, origin='https://site.test') => new Request('https://site.test/api/live-tower-overrides/p2-tower-265', {method:'PATCH',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});

test('RTK IP API denies anonymous, noneditor and cross-origin writes', async () => {
  const h=harness();
  try {
    assert.equal((await h.patch(request({rtkLocalIp:'192.168.1.10'}),context)).status,401);
    h.setUser('viewer@example.com');
    assert.equal((await h.patch(request({rtkLocalIp:'192.168.1.10'}),context)).status,403);
    h.setUser('hannah.shu@flyzipline.com');
    assert.equal((await h.patch(request({rtkLocalIp:'192.168.1.10'},'https://elsewhere.test'),context)).status,403);
    assert.equal(h.db.prepare('SELECT COUNT(*) AS n FROM tower_overrides').get().n,0);
  } finally {h.db.close();}
});

test('authorized IP save persists, supports clearing and preserves other fields', async () => {
  const h=harness();
  try {
    h.setUser('hannah.shu@flyzipline.com');
    h.db.prepare("INSERT INTO tower_overrides (tower_id,lock_code,network_switch,rtk_status,updated_at) VALUES (?,?,?,?,?)").run('p2-tower-265','test-code','22','Active','test');
    assert.equal((await h.patch(request({rtkLocalIp:' 192.168.1.10 '}),context)).status,200);
    const row=h.db.prepare('SELECT * FROM tower_overrides').get();
    assert.equal(row.rtk_local_ip,'192.168.1.10');
    assert.equal(row.network_switch,'22'); assert.equal(row.rtk_status,'Active'); assert.equal(row.lock_code,'test-code');
    assert.equal((await h.get()).status,200);
    assert.equal((await (await h.get()).json()).overrides['p2-tower-265'].rtkLocalIp,'192.168.1.10');
    assert.equal((await h.patch(request({rtkLocalIp:''}),context)).status,200);
    assert.equal((await (await h.get()).json()).overrides['p2-tower-265'].rtkLocalIp,'');
    h.setUser('viewer@example.com');
    const read=await (await h.get()).json();
    assert.equal(read.canEdit,false); assert.equal(read.overrides['p2-tower-265'].lockCode,undefined);
  } finally {h.db.close();}
});

test('IP validation rejects malformed values and accepts IPv6 for existing editors', async () => {
  const h=harness();
  try {
    h.setUser('gio.baena@flyzipline.com');
    for (const value of ['999.1.2.3','http://192.168.1.1','not an IP',42,null]) {
      assert.equal((await h.patch(request({rtkLocalIp:value}),context)).status,400);
    }
    assert.equal((await h.patch(request({rtkLocalIp:'fd00::1'}),context)).status,200);
    assert.equal(h.db.prepare('SELECT rtk_local_ip FROM tower_overrides').get().rtk_local_ip,'fd00::1');
  } finally {h.db.close();}
});


test('supplied site computer names are read-only even for editors', async()=>{
 const h=harness();
 try {
   h.setUser('hannah.shu@flyzipline.com');
   assert.equal((await h.patch(request({rtkComputerName:'replacement'}),context)).status,400);
   assert.equal(h.db.prepare('SELECT COUNT(*) AS n FROM tower_overrides').get().n,0);
   h.setUser('viewer@example.com');
   const data=await (await h.get()).json();
   assert.equal(Object.keys(data.rtkComputers).length,18);
   assert.equal(data.rtkComputers['5987'],'rtk-access-royse city');
   assert.equal(data.rtkComputers['4627'],'rtk-access-denton');
   assert.equal(data.canEdit,false);
 } finally {h.db.close();}
});


test('only the seven group members edit; all former individual editors are read-only',async()=>{
 const h=harness();try{
  for(const email of ['hannah.shu@flyzipline.com','gio.baena@flyzipline.com','evan.britton@flyzipline.com','johnny.axtell@flyzipline.com','pavani.tenneti@flyzipline.com','stephen.quinlan@flyzipline.com','tom.pooler@flyzipline.com']){
   h.setUser(email);assert.equal((await h.patch(request({networkSwitch:'22'}),context)).status,200,email);assert.equal((await(await h.get()).json()).canEdit,true,email);
  }
  for(const email of ['eddy.ceniceros@flyzipline.com','owome.bernard@flyzipline.com','marshall.crabtree@flyzipline.com','hunter.norrie@flyzipline.com','jacob.diaz@flyzipline.com','lloyd.smith@flyzipline.com','justin.barlage@flyzipline.com','jared.johnson@flyzipline.com','matthew.galofaro@flyzipline.com','mark.truty@flyzipline.com','ray.burris@flyzipline.com']){
   h.setUser(email);assert.equal((await(await h.get()).json()).canEdit,false,email);
   for(const body of [{networkSwitch:'99'},{lockCode:'forbidden'},{rtkLocalIp:'192.168.1.10'},{rtkStatus:'Active'},{ntripStatus:'Disabled'}])assert.equal((await h.patch(request(body),context)).status,403,email);
   assert.equal((await(await h.get()).json()).overrides['p2-tower-265'].lockCode,undefined);
  }
  h.setUser('hannah.shu@flyzipline.com');h.setGroupMembers([]);assert.equal((await h.patch(request({ntripStatus:'Enabled'}),context)).status,403);
 }finally{h.db.close()}
});

test('current resurveyor group members edit fields without individual grants and removal revokes group-only editing',async()=>{
 const h=harness();try{
  h.setUser('surveyor@flyzipline.com');assert.equal((await(await h.get()).json()).canEdit,false);h.setGroupMembers(['surveyor@flyzipline.com']);assert.equal((await(await h.get()).json()).canEdit,true);
  assert.equal((await h.patch(request({rtkLocalIp:'192.168.1.12',networkSwitch:'7',lockCode:'fixture-code',rtkStatus:'Down'}),context)).status,200);assert.equal((await h.add(editorRequest({email:'new@flyzipline.com'}))).status,200);
  assert.equal(h.db.prepare('SELECT COUNT(*) n FROM dashboard_editor_grants').get().n,1);h.setGroupMembers([]);assert.equal((await h.patch(request({rtkStatus:'Active'}),context)).status,403);
 }finally{h.db.close()}
});


test('NTRIP status is editor-only, validates choices and preserves all other tower fields',async()=>{
 const h=harness();try{
  assert.equal((await h.patch(request({ntripStatus:'Disabled'}),context)).status,401);
  h.setUser('viewer@flyzipline.com');assert.equal((await h.patch(request({ntripStatus:'Disabled'}),context)).status,403);
  h.setUser('hannah.shu@flyzipline.com');assert.equal((await h.patch(request({ntripStatus:'Disabled'},'https://evil.test'),context)).status,403);
  for(const value of [null,0,true,'disabled','Active','<@bad>'])assert.equal((await h.patch(request({ntripStatus:value}),context)).status,400);
  assert.equal((await h.patch(request({rtkStatus:'Active',lockCode:'fixture-code',networkSwitch:'7',rtkLocalIp:'192.168.1.10'}),context)).status,200);
  const before=h.db.prepare('SELECT * FROM tower_overrides').get();assert.equal(before.ntrip_status,null);
  for(const ntripStatus of ['Enabled','Disabled','Not recorded']){
   assert.equal((await h.patch(request({ntripStatus}),context)).status,200);
   const saved=h.db.prepare('SELECT * FROM tower_overrides').get();assert.equal(saved.ntrip_status,ntripStatus);
   for(const field of ['lock_code','network_switch','rtk_local_ip','rtk_status'])assert.equal(saved[field],before[field]);
   h.setUser('viewer@flyzipline.com');const data=await(await h.get()).json();assert.equal(data.canEdit,false);assert.equal(data.overrides['p2-tower-265'].ntripStatus,ntripStatus);assert.equal(data.overrides['p2-tower-265'].lockCode,undefined);h.setUser('hannah.shu@flyzipline.com');
  }
  await h.patch(request({ntripStatus:'Disabled'}),context);await h.patch(request({rtkStatus:'Down'}),context);
  assert.equal(h.db.prepare('SELECT ntrip_status FROM tower_overrides').get().ntrip_status,'Disabled');
 }finally{h.db.close()}
});

test('NTRIP dropdown has an explicit unknown state and renders read-only for viewers',()=>{
 const source=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
 const fragment=source.slice(source.indexOf('function isEnnisTower('),source.indexOf('async function saveNtripStatus('));
 const ctx=vm.createContext({NTRIP_STATUS_CHOICES:['Not recorded','Enabled','Disabled'],canEditDashboard:false,pendingNtripStatus:new Set(),escapeHtml:v=>String(v).replaceAll('<','&lt;').replaceAll('>','&gt;')});vm.runInContext(fragment,ctx);
 assert.equal(ctx.ntripStatusControl({towerId:'p2-tower-191',siteName:'US/DFW/Ennis/Walmart-0286'}),'<span class="position-readonly">Not recorded</span>');ctx.canEditDashboard=true;
 const html=ctx.ntripStatusControl({id:'t191',towerId:'p2-tower-191',siteName:'US/DFW/Ennis/Walmart-0286',ntripStatus:'Disabled'});assert.match(html,/NTRIP status for tower p2-tower-191/);assert.match(html,/<option value="Disabled" selected>/);assert.equal((html.match(/<option /g)||[]).length,3);assert.equal(ctx.ntripStatusControl({id:'t265',towerId:'p2-tower-265',siteName:'US/DFW/Anna/Walmart-6963',ntripStatus:'Enabled'}),'');ctx.canEditDashboard=false;assert.equal(ctx.ntripStatusControl({siteName:'US/DFW/Anna/Walmart-6963'}),'');
});
