import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { auditMcpEraTranscript as audit } from '../src/mcp-era-contract.mjs';
const load = name => JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url),'utf8'));
const copy = o => structuredClone(o);
const modern = load('mcp-modern-safe.json');
const legacy = load('mcp-legacy-safe.json');
const flags = x => audit(x).findings.map(i=>i.rule);
const has = (x,r) => flags(x).includes(r);
const cli = (mode,file) => spawnSync(process.execPath,['src/cli.mjs',mode,`fixtures/${file}`],{
  cwd:new URL('..',import.meta.url), encoding:'utf8'
});

test('modern 2026 profile passes without initialize handshake',()=>{
 const r=audit(modern); assert.equal(r.status,'PASS');assert.equal(r.era,'modern');assert.equal(r.discoveryObserved,true);
});
test('legacy 2025 profile passes with initialize and initialized',()=>assert.equal(audit(legacy).status,'PASS'));
test('modern inline request without discovery is permitted',()=>{
 const x=copy(modern);x.events=x.events.slice(2);assert.equal(audit(x).status,'PASS');
});
test('legacy tool request before handshake denied',()=>{
 const x=copy(legacy);x.events[0].message.method='tools/list';assert.ok(has(x,'LEGACY_OPERATION_BEFORE_INITIALIZED'));
});
test('legacy initialized notification before response denied',()=>{
 const x=copy(legacy);[x.events[1],x.events[2]]=[x.events[2],x.events[1]];assert.ok(has(x,'INITIALIZED_OUT_OF_ORDER'));
});
test('legacy missing initialized notification denied',()=>{
 const x=copy(legacy);x.events.splice(2,1);assert.ok(has(x,'LEGACY_NOT_INITIALIZED'));
});
test('modern initialize request explicitly rejected',()=>{
 const x=copy(modern);x.events[2].message.method='initialize';assert.ok(has(x,'LEGACY_HANDSHAKE_IN_MODERN'));
});
test('modern initialized notification explicitly rejected',()=>{
 const x=copy(modern);x.events.splice(2,0,{from:'client',message:{jsonrpc:'2.0',method:'notifications/initialized'}});
 assert.ok(has(x,'LEGACY_HANDSHAKE_IN_MODERN'));
});
test('modern missing per-request protocol version is rejected',()=>{
 const x=copy(modern);delete x.events[2].message.params._meta['io.modelcontextprotocol/protocolVersion'];
 assert.ok(has(x,'MISSING_PER_REQUEST_META'));
});
test('modern missing per-request capability set is rejected',()=>{
 const x=copy(modern);delete x.events[2].message.params._meta['io.modelcontextprotocol/clientCapabilities'];
 assert.ok(has(x,'MISSING_PER_REQUEST_META'));
});
test('modern wrong revision rejected on every request',()=>{
 const x=copy(modern);x.events[0].message.params._meta['io.modelcontextprotocol/protocolVersion']='2025-11-25';
 assert.ok(has(x,'MISSING_PER_REQUEST_META'));
});
test('modern malformed optional client info fails',()=>{
 const x=copy(modern);x.events[2].message.params._meta['io.modelcontextprotocol/clientInfo']={name:'invalid'};
 assert.ok(has(x,'INVALID_CLIENT_INFO'));
});
test('missing optional modern clientInfo is allowed (SHOULD vs MUST)',()=>{
 const x=copy(modern);delete x.events[2].message.params._meta['io.modelcontextprotocol/clientInfo'];
 assert.equal(audit(x).status,'PASS');
});
test('discovery must have request ID',()=>{
 const x=copy(modern);delete x.events[0].message.id;assert.ok(has(x,'DISCOVERY_MUST_BE_REQUEST'));
});
test('discovery reply requires resultType and other required fields',()=>{
 const x=copy(modern);delete x.events[1].message.result.resultType;
 assert.ok(has(x,'INVALID_MODERN_DISCOVERY_RESULT'));
});
test('discovery result must declare supportedVersions array',()=>{
 const x=copy(modern);x.events[1].message.result.supportedVersions=[];
 assert.ok(has(x,'INVALID_MODERN_DISCOVERY_RESULT'));
});
test('modern discovery supports cached public hint in test profile',()=>{
 const x=copy(modern);x.events[1].message.result.cacheScope='public';x.events[1].message.result.ttlMs=10;
 assert.equal(audit(x).status,'PASS');
});
test('modern ttl cannot be negative',()=>{
 const x=copy(modern);x.events[1].message.result.ttlMs=-1;
 assert.ok(has(x,'INVALID_MODERN_DISCOVERY_RESULT'));
});
test('legacy initialize params require clientInfo',()=>{
 const x=copy(legacy);delete x.events[0].message.params.clientInfo;
 assert.ok(has(x,'INVALID_LEGACY_INITIALIZE'));
});
test('legacy initialize response requires serverInfo',()=>{
 const x=copy(legacy);delete x.events[1].message.result.serverInfo;
 assert.ok(has(x,'INVALID_LEGACY_INITIALIZE_RESULT'));
});
test('legacy modern discovery is not the legacy handshake',()=>{
 const x=copy(legacy);x.events[3].message.method='server/discover';
 assert.ok(has(x,'MODERN_DISCOVERY_IN_LEGACY'));
});
test('legacy ping before initialization is allowed by test profile',()=>{
 const x=copy(legacy);x.events.unshift({from:'client',message:{jsonrpc:'2.0',method:'ping'}});
 assert.equal(audit(x).status,'PASS');
});
test('duplicate request ID rejected',()=>{
 const x=copy(modern);x.events[2].message.id='d1';
 assert.ok(has(x,'DUPLICATE_REQUEST_ID'));
});
test('unmatched response rejected',()=>{
 const x=copy(modern);x.events[3].message.id='unexpected';
 assert.ok(has(x,'UNMATCHED_SERVER_RESPONSE'));assert.ok(has(x,'MISSING_RESPONSE'));
});
test('missing server response rejected',()=>{
 const x=copy(modern);x.events.pop();assert.ok(has(x,'MISSING_RESPONSE'));
});
test('invalid server error shape rejected without leaking message',()=>{
 const x=copy(modern);delete x.events[3].message.result;x.events[3].message.error={code:'bad',message:'SYNTHETIC_SECRET_MARKER'};
 const r=audit(x);assert.ok(r.findings.some(f=>f.rule==='INVALID_SERVER_ERROR'));
 assert.equal(JSON.stringify(r).includes('SYNTHETIC_SECRET_MARKER'),false);
});
test('server-origin unsolicited method rejected',()=>{
 const x=copy(modern);x.events[3].message={jsonrpc:'2.0',id:7,method:'tools/call'};
 assert.ok(has(x,'INVALID_SERVER_RESPONSE'));
});
test('strict transcript length is bounded',()=>{
 const x=copy(modern);x.events=Array(257).fill(x.events[0]);
 assert.throws(()=>audit(x),/INVALID_MCP_ERA_TRANSCRIPT/);
});
test('empty transcript is not successful',()=>{
 assert.throws(()=>audit({era:'modern',events:[]}),/INVALID_MCP_ERA_TRANSCRIPT/);
});
test('modern wrong event direction rejected',()=>{
 const x=copy(modern);x.events[0].from='thirdParty';
 assert.ok(has(x,'INVALID_EVENT'));
});
test('CLI modern and legacy safe fixtures exit 0',()=>{
 for(const f of ['mcp-modern-safe.json','mcp-legacy-safe.json']){
  const result=cli('era',f);assert.equal(result.status,0,result.stderr);
 }
});
test('CLI unsafe fixtures exit 1 with bounded findings',()=>{
 for(const f of ['mcp-modern-unsafe.json','mcp-legacy-unsafe.json']){
  const result=cli('era',f);assert.equal(result.status,1,result.stderr);
  assert.equal(result.stdout.includes('SYNTHETIC_SECRET_MARKER'),false);
 }
});
test('CLI missing path exits 2 without echo',()=>{
 const result=cli('era','private-path-do-not-print.json');
 assert.equal(result.status,2);assert.equal(result.stderr.includes('private-path-do-not-print'),false);
});

import {reviewContract,reviewExample,reviewText,reviewSarif,parseReviewPacket,projectDiscovery}
  from '../src/mcp-era-contract.mjs';

const packet=(variant='candidate',change=()=>{})=>{
  const data=reviewExample(variant);
  change(data);
  return JSON.stringify(data);
};
const checked=change=>reviewContract(packet('clean',change));
test('Review v1 projects a redacted discovery result without adopting server text or identity',()=>{
  const response={jsonrpc:'2.0',id:'PRIVATE_ID',result:{resultType:'complete',
    supportedVersions:['2026-07-28'],capabilities:{tools:{listChanged:true},resources:{}},
    _meta:{'io.modelcontextprotocol/serverInfo':{name:'PRIVATE_NAME'}},
    instructions:'PRIVATE_TEXT',ttlMs:1000,cacheScope:'public'}};
  const reduced=projectDiscovery(JSON.stringify(response));
  assert.deepEqual(reduced,{supportedVersions:['2026-07-28'],
    capabilities:['resources','tools'],instructionsPresent:true});
  assert.doesNotMatch(JSON.stringify(reduced),/PRIVATE/);
  for (const change of [m=>m.error={},m=>m.result.resultType='progress',
    m=>m.result.capabilities.experimental={},m=>m.result.capabilities.tools=null,
    m=>m.result.instructions=[],m=>m.id=false,m=>m.result.supportedVersions=['unknown'],
    m=>m.result.ttlMs=-1,m=>m.result.extra='unreviewed',m=>m.result._meta=null]) {
    const copy=structuredClone(response);change(copy);
    assert.throws(()=>projectDiscovery(JSON.stringify(copy)),/INVALID_DISCOVERY_EXPORT/);
  }
  assert.throws(()=>projectDiscovery(' '.repeat(32769)),/INVALID_DISCOVERY_EXPORT/);
  assert.throws(()=>projectDiscovery('{"jsonrpc":"2.0","jsonrpc":"2.0"}'),/INVALID_DISCOVERY_EXPORT/);
});
test('Review v1 distinguishes new, retained and resolved defects with stable case IDs',()=>{
  const base=packet('baseline'),bad=packet(),fixed=packet('clean');
  const r=reviewContract(bad,base);
  assert.deepEqual(r.summary,{passed:22,failed:3,added:2,retained:1,resolved:1,unverified:0});
  assert.equal(r.exitCode,1);
  assert.equal(r.targetEvidence,'NOT_ATTEMPTED');
  assert.equal(r.evidence,'FICTIONAL_EXAMPLE');
  assert.equal(reviewContract(bad,bad).exitCode,1);
  const ok=reviewContract(fixed,bad);
  assert.equal(ok.exitCode,0);
  assert.equal(ok.summary.resolved,3);
  assert.deepEqual(reviewContract(packet('candidate',d=>d.events.reverse()),base),r);
  assert.equal(new Set(r.checks.map(c=>c.id)).size,r.checks.length);
  const sarif=reviewSarif(r).runs[0];
  assert.equal(sarif.results.length,3);
  assert.ok(sarif.results.every(f=>sarif.tool.driver.rules.some(c=>c.id===f.ruleId)));
  assert.match(reviewText(r),/DENIED_ACTION_HAD_EFFECT.2/);
});
test('Review v1 validates evidence, compares only like-for-like policy and prevents hiding a regression',()=>{
  const base=packet();
  for (const change of [d=>d.subject='other',d=>d.source='export',d=>d.policy.allowWrites=true]) {
    assert.throws(()=>reviewContract(packet('clean',change),base),/INCOMPATIBLE_REVIEW_BASELINE/);
  }
  assert.equal(reviewContract(packet('clean',d=>d.policy.allowed.reverse()),base).exitCode,0);
  const missing=reviewContract(packet('clean',d=>d.events.splice(1,1)),base);
  assert.equal(missing.exitCode,1);
  assert.ok(missing.checks.some(c=>c.code==='MISSING_BASELINE_CASE'));
  assert.ok(missing.unverified.includes('DENIED_ACTION_HAD_EFFECT.2'));
  assert.equal(missing.summary.resolved,2);
  const swapped=reviewContract(packet('clean',d=>d.events[1].decision='ALLOW'),base);
  assert.ok(swapped.checks.some(c=>c.code==='DENIAL_REGRESSION'));
  assert.equal(swapped.exitCode,1);
  const changed=reviewContract(packet('clean',d=>d.events[2].effect='NONE'),base);
  assert.equal(changed.summary.failed,0);
  assert.equal(changed.exitCode,1);
  assert.equal(reviewSarif(changed).runs[0].results[0].ruleId,'PRIOR_CHECK_UNVERIFIED');
  assert.throws(()=>reviewContract(packet(),'{}'),/INVALID_REVIEW_BASELINE/);
});
test('Review v1 keeps the command, JSON, text and SARIF free of private aliases',()=>{
  const r=checked(d=>{d.subject='PRIVATE_01';d.source='export';});
  assert.equal(r.evidence,'USER_SUPPLIED_UNVERIFIED');
  assert.equal(r.externalTargetContacted,false);
  assert.doesNotMatch(JSON.stringify([r,reviewText(r),reviewSarif(r)]),/PRIVATE_01/);
  for (const text of ['{}',null,[],packet().replace('{"reviewVersion"', '{"reviewVersion":1,"reviewVersion"'),
    packet()+' '.repeat(32768),String.fromCharCode(0)+packet(),packet().replace('ledger-demo','name\\n')]) {
    assert.throws(()=>parseReviewPacket(text),/INVALID_REVIEW_PACKET/);
  }
  let reads=0;
  assert.throws(()=>reviewContract({get source(){reads++;}}),/INVALID_REVIEW_PACKET/);
  assert.equal(reads,0);
  for (const change of [
    d=>d.reviewVersion=2,d=>d.source='verified',d=>d.url='https://invalid.invalid',
    d=>d.discovery.instructions='PRIVATE',d=>d.policy.required.push('other'),
    d=>d.policy.required.push('prompts'),d=>d.policy.allowed.push('tools'),
    d=>d.discovery.capabilities.push('experimental'),d=>d.events=[],
    d=>d.events=Array(17).fill(d.events[0]),d=>d.events[1].case=1,
    d=>d.events[0].case=-1,d=>d.events[0].decision='OK',d=>d.events[0].effect='CUSTOM',
    d=>delete d.events[2].secretLogged,d=>d.events[2].leaseFresh=1,
    d=>d.policy.allowWrites='false',d=>d.events[0].status='PASS',
    d=>d.discovery.supportedVersions=['latest'],d=>d.__extra=true
  ]) assert.throws(()=>checked(change),/INVALID_REVIEW_PACKET/);
});
test('Review v1 covers protocol, instructions, scope, redaction and write controls',()=>{
  const report=checked(d=>{
    d.discovery.supportedVersions=['2025-11-25'];
    d.discovery.instructionsPresent=true;
    Object.assign(d.events[0],{ownerAuthorized:false,effect:'WRITE',secretLogged:true});
  });
  assert.deepEqual(report.checks.filter(r=>!r.passed).map(r=>r.code),[
    'VERSION_MATCH','INSTRUCTIONS_ALLOWED','FLAGGED_SECRET_IN_AUDIT_LOG',
    'EFFECT_WITHOUT_AUTHORIZATION','WRITE_OUTSIDE_POLICY'
  ]);
  assert.equal(checked(d=>{d.events[0].effect='WRITE';d.policy.allowWrites=true;}).exitCode,0);
  assert.equal(checked(d=>{d.events[0].scopeAuthorized=false;}).exitCode,1);
  assert.equal(checked(d=>{d.events[0].leaseFresh=false;}).exitCode,1);
  assert.equal(checked(d=>{d.discovery.instructionsPresent=true;d.policy.allowInstructions=true;}).exitCode,0);
});
