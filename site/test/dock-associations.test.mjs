import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { LATEST_DOCK_TOWERS_SQL } from '../lib/rtk-tower-sql.ts';

test('dock mappings use only unambiguous current bay assignments and preserve cleared associations',()=>{
 const db=new DatabaseSync(':memory:');try{
  db.exec('CREATE TABLE bays (DOCK_ID TEXT,TOWER_ID TEXT,SITE_ID TEXT,_FIVETRAN_ACTIVE INTEGER,_FIVETRAN_DELETED INTEGER)');
  const add=db.prepare('INSERT INTO bays VALUES (?,?,?,?,?)');
  add.run('dock-moved','old-tower','site',0,0);add.run('dock-moved','new-tower','site',1,0);
  add.run('dock-cleared','old-tower','site',0,0);add.run('dock-cleared',null,'site',1,0);
  add.run('dock-deleted','deleted-tower','site',1,1);
  add.run('dock-ambiguous','tower-a','site',1,0);add.run('dock-ambiguous','tower-b','site',1,0);
  add.run(null,'empty-bay','site',1,0);
  const rows=db.prepare(LATEST_DOCK_TOWERS_SQL.replace('BIZ.DBT_STG.STG_OBS_V2__BAYS','bays')).all();
  const byDock=Object.fromEntries(rows.map(row=>[row.DOCK_ID,row.TOWER_ID]));
  assert.equal(byDock['dock-moved'],'new-tower');assert.equal(byDock['dock-cleared'],null);
  assert.equal(Object.hasOwn(byDock,'dock-deleted'),false);assert.equal(Object.hasOwn(byDock,'dock-ambiguous'),false);
  assert.equal(rows.length,2);
 }finally{db.close()}
});
