import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeObservations, advanceTower, reminderDue, loweredNoticeDue, towerNotificationText, formatNotificationTime, DELAY, FRESH } from '../lib/tower-observations.ts';
const now = Date.parse('2026-10-21T19:00:00Z');
const observation = (lowered, at) => ({ tower: 'p2-tower-264', site: 'US/DFW/Anna/Walmart-6963', lowered, at });
const payload = (rows) => ({ query_id: 'query-1', result_set: { data: rows, resultSetMetaData: { numRows: rows.length, rowType: ['TOWER_ID','SITE_NAME','IS_LOWERED','OBSERVED_AT'].map(name => ({name})) } } });

test('Slack timestamps use Dallas time with the correct daylight-saving label', () => {
  assert.equal(formatNotificationTime(Date.parse('2026-10-22T14:40:51.287Z')), 'Oct 22, 2026, 9:40:51 AM CDT');
  assert.equal(formatNotificationTime(Date.parse('2027-01-22T14:40:51.287Z')), 'Jan 22, 2027, 8:40:51 AM CST');
  const state={site:'US/DFW/Waxahachie/Walmart-0260',lowered:true,at:Date.parse('2026-10-22T14:59:59.486Z'),pendingLoweredAt:Date.parse('2026-10-22T14:40:51.287Z'),raisedAt:Date.parse('2026-10-22T14:10:00Z'),notified:false};
  const lowered=towerNotificationText('lowered','p2-tower-72',state);
  assert.match(lowered,/9:40:51 AM CDT/); assert.match(lowered,/9:59:59 AM CDT/);
  const raised=towerNotificationText('raised','p2-tower-72',state);
  assert.match(raised,/Observed raised: Oct 22, 2026, 9:10:00 AM CDT/); assert.match(raised,/Observed lowered: Not recorded/);assert.doesNotMatch(raised,/at least|30 minutes|Snowflake/);
  assert.doesNotMatch(lowered+raised,/2026-10-22T|Z\./);
});
test('validates complete payload and rejects truncated, empty, invalid and future observations', () => {
  const row = ['p2-tower-264','US/DFW/Anna/Walmart-6963','false',new Date(now).toISOString()];
  assert.equal(decodeObservations(payload([row]),now)[0].lowered,false);
  const partial=payload([row]); partial.result_set.resultSetMetaData.numRows=2;
  assert.throws(()=>decodeObservations(partial,now));
  assert.throws(()=>decodeObservations(payload([]),now));
  assert.equal(decodeObservations(payload([Object.assign([...row],{3:new Date(now-FRESH-1).toISOString()})]),now).length,1);
  for(const change of [{3:new Date(now-7*60*60_000).toISOString()}, {3:new Date(now+120000).toISOString()}, {2:'unknown'}, {0:'__proto__'}, {1:'Other/Site'}]) {
    assert.throws(()=>decodeObservations(payload([Object.assign([...row],change)]),now));
  }
});
test('initial raised baseline does not ping; lower to raised waits the full 30 minutes', () => {
  let state=advanceTower(undefined,[observation(false,now)],0,now);
  assert.equal(reminderDue(state,now),false);
  state=advanceTower(state,[observation(true,now+1000), observation(false,now+2000)],now,now+2000);
  assert.equal(state.raisedAt,now+2000);
  state=advanceTower(state,[observation(false,now+2000+DELAY-1)],now+2000,now+2000+DELAY-1);
  assert.equal(reminderDue(state,now+2000+DELAY-1),false);
  assert.equal(reminderDue(state,now+2000+DELAY),false);
  state=advanceTower(state,[observation(false,now+2000+DELAY)],now+2000+DELAY-1,now+2000+DELAY);
  assert.equal(reminderDue(state,now+2000+DELAY),true);
});
test('replay retains brief lowering, repeated batches preserve timer, and re-lowering cancels', () => {
  let state={...observation(false,now-10000), raisedAt:null, notified:false};
  const rows=[observation(true,now-9000),observation(false,now-8000),observation(false,now)];
  state=advanceTower(state,rows,now-10000,now);
  assert.equal(state.raisedAt,now-8000);
  assert.deepEqual(advanceTower(state,rows,now,now),state);
  state=advanceTower(state,[observation(true,now+1000)],now,now+1000);
  assert.equal(state.raisedAt,null);
  assert.equal(reminderDue(state,now+DELAY),false);
});

test('archive lag permits evidence-backed reminders but never infers 30 minutes from wall-clock alone', () => {
  const state={site:'US/DFW/Anna/Walmart-6963',lowered:false,at:now-60*60_000,raisedAt:now-95*60_000,notified:false};
  assert.equal(reminderDue(state,now),true);
  assert.equal(reminderDue({...state,raisedAt:state.at-5*60_000},now),false);
  assert.equal(reminderDue({...state,at:now-FRESH-1,raisedAt:now-FRESH-DELAY},now),false);
});

test('lowered notice survives raising and replay; successful delivery suppresses duplicates', () => {
  let state=advanceTower(undefined,[observation(false,now-3000)],0,now-3000);
  state=advanceTower(state,[observation(true,now-2000),observation(false,now-1000)],now-3000,now);
  assert.equal(loweredNoticeDue(state,now),true);
  assert.equal(state.pendingLoweredAt,now-2000);
  const text=towerNotificationText('lowered','p2-tower-264',state);
  assert.match(text,/reported lowered/); assert.match(text,/Latest Snowflake observation: Raised/);
  assert.doesNotMatch(text,/<@|@here|@channel/);
  state={...state,loweredNotifiedAt:state.pendingLoweredAt,pendingLoweredAt:null};
  state=advanceTower(state,[observation(true,now-2000),observation(false,now-1000)],now,now);
  assert.equal(loweredNoticeDue(state,now),false);
  state=advanceTower(state,[observation(true,now+1000)],now,now+1000);
  assert.equal(loweredNoticeDue(state,now+1000),true);
});

test('existing lowered state upgrades without losing raised timers and tags RTK Resurveyors only for resurvey', () => {
  const old={site:'US/DFW/Anna/Walmart-6963',lowered:true,at:now-60000,raisedAt:null,notified:false};
  const state=advanceTower(old,[observation(false,now)],now-60000,now);
  assert.equal(state.pendingLoweredAt,old.at);
  assert.equal(state.raisedAt,now);
  assert.match(towerNotificationText('raised','p2-tower-264',{...state,at:now+DELAY}),/<!subteam\^S0CF5RJNGP5\|rtk-resurveyors>/);
  const baseline=advanceTower(undefined,[observation(true,now)],0,now);
  assert.equal(loweredNoticeDue(baseline,now),true);
});
test('stale and already-notified towers do not ping; long gaps establish a new baseline', () => {
  const state={site:'US/DFW/Anna/Walmart-6963',lowered:false,at:now,raisedAt:now-DELAY,notified:false};
  assert.equal(reminderDue(state,now),true);
  assert.equal(reminderDue({...state,notified:true},now),false);
  assert.equal(reminderDue({...state,at:now-FRESH-1},now),false);
  assert.equal(advanceTower(state,[observation(false,now)],now-7*60*60_000,now).raisedAt,null);
});

test('resurvey copy uses short locations and labels recorded lowering and raising as observations',()=>{
 const state={site:'US/DFW/Kaufman/Walmart-4164',lowered:false,at:now+DELAY,raisedAt:now,notified:false,loweredNotifiedAt:now-60000,pendingLoweredAt:null};
 const text=towerNotificationText('raised','p2-tower-101',state);
 assert.match(text,/^Tower 101 at Kaufman RTK needs to be resurveyed\./);assert.match(text,/Observed lowered: Oct 21, 2026, 1:59:00 PM CDT/);assert.match(text,/Observed raised: Oct 21, 2026, 2:00:00 PM CDT/);
 assert.match(towerNotificationText('raised','p2-tower-217',{...state,site:'US/DFW/Dallas/Walmart-2427'}),/Dallas\/Walmart-2427/);
 assert.doesNotMatch(text,/US\/DFW|30 minutes|Snowflake/);
});
