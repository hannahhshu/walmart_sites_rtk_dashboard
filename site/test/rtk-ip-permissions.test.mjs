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

test('editor grants reject anonymous users, viewers, cross-origin requests and forged roles',async()=>{
 const h=harness();try{
  assert.equal((await h.add(editorRequest({email:'new.editor@flyzipline.com'}))).status,401);
  h.setUser('viewer@flyzipline.com');assert.equal((await h.add(editorRequest({email:'new.editor@flyzipline.com'}))).status,403);
  assert.equal((await h.editors()).status,403);
  h.setUser('hannah.shu@flyzipline.com');assert.equal((await h.add(editorRequest({email:'new.editor@flyzipline.com'},'https://evil.test'))).status,403);
  for(const body of [null,[],{email:'new.editor@flyzipline.com',role:'admin'},{email:'new.editor@flyzipline.com',addedBy:'fake'}, {email:'outside@example.com'},{email:'bad email@flyzipline.com'},{email:42}]) assert.equal((await h.add(editorRequest(body))).status,400);
  assert.equal(h.db.prepare('SELECT COUNT(*) n FROM dashboard_editor_grants').get().n,0);
 }finally{h.db.close()}
});

test('all original editors can manage access; additions are normalized, audited and idempotent',async()=>{
 const h=harness();try{
  for(const email of dashboardAccessManagers()) {
   h.setUser(email);assert.equal((await h.editors()).status,200);
   assert.equal((await h.add(editorRequest({email}))).status,200);
  }
  assert.equal(h.db.prepare('SELECT COUNT(*) n FROM dashboard_editor_grants').get().n,0);
  h.setUser('pavani.tenneti@flyzipline.com');let result=await h.add(editorRequest({email:' NEW.EDITOR@FLYZIPLINE.COM '}));
  assert.equal(result.status,200);assert.equal((await result.json()).email,'new.editor@flyzipline.com');
  h.setUser('jared.johnson@flyzipline.com');assert.equal((await h.add(editorRequest({email:'new.editor@flyzipline.com'}))).status,200);
  const rows=h.db.prepare('SELECT * FROM dashboard_editor_grants').all();assert.equal(rows.length,1);assert.equal(rows[0].added_by,'pavani.tenneti@flyzipline.com');assert.ok(rows[0].added_at>0);
  const list=await(await h.editors()).json();assert.equal(list.editors.length,18);assert.equal(list.editors.find(item=>item.email==='new.editor@flyzipline.com').canManageAccess,false);
 }finally{h.db.close()}
});

test('saved editor grants enable field editing but never grant access management',async()=>{
 const h=harness();try{
  h.setUser('hannah.shu@flyzipline.com');await h.add(editorRequest({email:'new.editor@flyzipline.com'}));
  h.setUser(' NEW.EDITOR@FLYZIPLINE.COM ');assert.equal((await(await h.get()).json()).canEdit,true);
  assert.equal((await h.patch(request({rtkLocalIp:'192.168.1.10',networkSwitch:'22',lockCode:'fixture-code',rtkStatus:'Down'}),context)).status,200);
  assert.equal(h.db.prepare('SELECT rtk_local_ip FROM tower_overrides').get().rtk_local_ip,'192.168.1.10');
  assert.equal((await h.editors()).status,403);
  assert.equal((await h.add(editorRequest({email:'another.editor@flyzipline.com'}))).status,403);

  assert.equal((await h.patch(request({rtkComputerName:'forbidden'}),context)).status,400);
 }finally{h.db.close()}
});

function harness() {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(new URL('../drizzle/0000_young_harrier.sql', import.meta.url), 'utf8'));
  db.exec(fs.readFileSync(new URL('../drizzle/0004_editable_rtk_local_ip.sql', import.meta.url), 'utf8'));
  db.exec(fs.readFileSync(new URL('../drizzle/0005_editable_rtk_computer_name.sql', import.meta.url), 'utf8'));
  db.exec(fs.readFileSync(new URL('../drizzle/0010_dashboard_editor_grants.sql', import.meta.url), 'utf8'));
  let user;
  const groupMembers=new Set();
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
    h.setUser('jared.johnson@flyzipline.com');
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


test('requested additional dashboard editors can save fields while computer names remain read-only',async()=>{
 const h=harness();
 try {
   for(const email of ['eddy.ceniceros@flyzipline.com','owome.bernard@flyzipline.com','marshall.crabtree@flyzipline.com','hunter.norrie@flyzipline.com','jacob.diaz@flyzipline.com','lloyd.smith@flyzipline.com','evan.britton@flyzipline.com','justin.barlage@flyzipline.com','jared.johnson@flyzipline.com','tom.pooler@flyzipline.com','matthew.galofaro@flyzipline.com','mark.truty@flyzipline.com']) {
     h.setUser(email);
     assert.equal((await h.patch(request({networkSwitch:'22'}),context)).status,200,email);
     assert.equal((await (await h.get()).json()).canEdit,true,email);
     assert.equal((await h.patch(request({rtkComputerName:'changed'}),context)).status,400,email);
   }
   h.setUser('unlisted@flyzipline.com');
   assert.equal((await h.patch(request({networkSwitch:'22'}),context)).status,403);
 }finally{h.db.close();}
});

test('current resurveyor group members edit fields without individual grants and removal revokes group-only editing',async()=>{
 const h=harness();try{
  h.setUser('surveyor@flyzipline.com');assert.equal((await(await h.get()).json()).canEdit,false);h.setGroupMembers(['surveyor@flyzipline.com']);assert.equal((await(await h.get()).json()).canEdit,true);
  assert.equal((await h.patch(request({rtkLocalIp:'192.168.1.12',networkSwitch:'7',lockCode:'fixture-code',rtkStatus:'Down'}),context)).status,200);assert.equal((await h.add(editorRequest({email:'new@flyzipline.com'}))).status,403);
  assert.equal(h.db.prepare('SELECT COUNT(*) n FROM dashboard_editor_grants').get().n,0);h.setGroupMembers([]);assert.equal((await h.patch(request({rtkStatus:'Active'}),context)).status,403);
 }finally{h.db.close()}
});
