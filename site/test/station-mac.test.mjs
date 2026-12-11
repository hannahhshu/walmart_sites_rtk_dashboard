import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
const source=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
test('spreadsheet mapping keeps primary and secondary towers distinct and does not guess tower 224',()=>{
 const ctx=vm.createContext({});vm.runInContext(source.slice(source.indexOf('const STATION_MAC_BY_TOWER'),source.indexOf('const RTK_LOCAL_IP_BY_TOWER'))+';globalThis.values=STATION_MAC_BY_TOWER;',ctx);
 assert.equal(Object.keys(ctx.values).length,36);
 assert.equal(ctx.values['p2-tower-264'],'8C:1C:DA:56:09:7F');assert.equal(ctx.values['p2-tower-265'],'8C:1C:DA:53:B4:04');
 assert.equal(ctx.values['p2-tower-222'],'8C:1C:DA:56:09:94');assert.equal(ctx.values['p2-tower-224'],undefined);
 assert.equal(new Set(Object.values(ctx.values)).size,36);
});
test('MAC controls are read-only for viewers and editor buttons stay tower-specific',()=>{
 const ctx=vm.createContext({canEditDashboard:false,escapeHtml:v=>String(v).replaceAll('<','&lt;')});
 vm.runInContext(source.slice(source.indexOf('function stationMacControl('),source.indexOf('const pendingMacEdits')),ctx);
 const site={id:'tower-264',towerId:'p2-tower-264',stationMacAddress:'AA:BB:CC:DD:EE:FF'};
 assert.doesNotMatch(ctx.stationMacControl(site),/<button/);
 ctx.canEditDashboard=true;assert.match(ctx.stationMacControl(site),/Edit station MAC address for tower p2-tower-264/);
 assert.match(ctx.stationMacControl({...site,stationMacAddress:''}),/Not recorded/);
});
test('MAC save updates in place only after acknowledgement, and a failed save keeps the old address',async()=>{
 const site={id:'site',towerId:'p2-tower-264',units:[{id:'unit'}],stationMacAddress:'11:22:33:44:55:66'};
 let fail=false;const ctx=vm.createContext({sites:[site],canEditDashboard:true,pendingUnits:new Set(),rtkStatusRevision:0,showToast(){},render(){},request:async(url,options)=>{assert.equal(url,'/api/live-tower-overrides/p2-tower-264');assert.equal(options.method,'PATCH');if(fail)throw Error('Denied');return {saved:true,...JSON.parse(options.body)};}});
 vm.runInContext(source.slice(source.indexOf('const pendingMacEdits'),source.indexOf('const pendingIpEdits')),ctx);
 await ctx.saveStationMacAddress('site','aa-bb-cc-dd-ee-ff');assert.equal(site.stationMacAddress,'AA:BB:CC:DD:EE:FF');assert.equal(ctx.pendingUnits.size,0);
 fail=true;await ctx.saveStationMacAddress('site','');assert.equal(site.stationMacAddress,'AA:BB:CC:DD:EE:FF');assert.equal(ctx.pendingUnits.size,0);
});
