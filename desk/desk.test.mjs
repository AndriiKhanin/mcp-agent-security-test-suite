import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import {makeEntry,updateEntry,demoEntry,openWorkspace,saveWorkspace,teamReport,
  csvReport,portfolioSummary,engagementScope} from './model.mjs';
import {reviewExample,reviewContract} from '../src/mcp-era-contract.mjs';
import {buildDesk,deskReceipt} from './build.mjs';

function entry(name,variant='clean') {
  return makeEntry(JSON.stringify({...reviewExample(variant),source:'export',subject:name}));
}
test('Desk builds from an explicit inventory, with an offline-only CSP and deterministic bytes',()=>{
  const html=buildDesk(),receipt=deskReceipt();
  assert.equal(receipt.htmlBytes,Buffer.byteLength(html));
  assert.equal(receipt.htmlSha256,createHash('sha256').update(html).digest('hex'));
  assert.equal(receipt.independentAudit,false);
  assert.equal(receipt.releaseApproved,false);
  assert.equal(html,buildDesk());
  assert.match(html,/default-src 'none'/);
  assert.match(html,/<html lang="en">/);
  assert.doesNotMatch(html,/navigator\.language/);
  assert.match(html,/Switch to Russian/);
  assert.match(html,/connect-src 'none'/);
  assert.doesNotMatch(html,/<script[^>]+src=|\beval\(|\bfetch\(|localStorage|indexedDB|https?:\/\/[^ ]+\.js\b/i);
  for (const tag of ['style','script']) {
    const payload=html.split('<'+tag+'>')[1].split('</'+tag+'>')[0];
    const hash=createHash('sha256').update(payload).digest('base64');
    assert.ok(html.includes(tag+"-src 'sha256-"+hash+"'"));
  }
  assert.ok(html.includes('SIL OPEN FONT LICENSE'));
  const pack=JSON.parse(readFileSync(new URL('../test/expected-package-files.json',import.meta.url)));
  assert.equal(pack.length,80);
  assert.ok(pack.every(p=>!p.startsWith('desk/')));
});
test('Portable bundle and CLI agree on results, current data, comparison and strict parsing',()=>{
  const browser=buildDesk().split('<script>')[1].split('</script>')[0];
  const api=runInNewContext(browser.split('const module6=')[0]+'module2;', {TextEncoder},{timeout:2000});
  assert.equal(typeof api.reviewContract,'function');
  for(const variant of ['baseline','candidate','clean']) {
    const current=JSON.stringify(reviewExample(variant)),before=JSON.stringify(reviewExample('baseline'));
    assert.equal(JSON.stringify(api.reviewContract(current,before)),JSON.stringify(reviewContract(current,before)));
    assert.throws(()=>api.reviewContract('{"v":1,"v":2}'));
  }
});
test('Assignments round trip. A saved decision or assignment cannot suppress a finding',()=>{
  const e=entry('private-project','candidate');
  const id=e.report.checks.find(c=>!c.passed).id;
  e.triage[id]={team:'product',step:'retest'};
  const saved=saveWorkspace([e]);
  assert.deepEqual(openWorkspace(saved),[e]);
  const next=updateEntry(e,JSON.stringify(e.current),null);
  assert.deepEqual(next.triage[id],{team:'product',step:'open'});
  assert.equal(next.report.exitCode,1);
  const fixed=updateEntry(e,JSON.stringify(entry('private-project').current),JSON.stringify(e.current));
  assert.deepEqual(fixed.triage,{});
  assert.equal(fixed.report.summary.resolved,3);
  assert.throws(()=>updateEntry(e,JSON.stringify(entry('other').current),null));
  for (const change of [
    p=>p.report={status:'PASS'},p=>p.triage[id].step='closed',p=>p.triage[id].team='=formula',
    p=>p.triage.unknown={team:'qa',step:'open'},p=>p.current.events[0].secretLogged='no'
  ]) {
    const raw=JSON.parse(saved);
    change(raw.entries[0]);
    assert.throws(()=>openWorkspace(JSON.stringify(raw)));
  }
  for(const bad of [saved+' '.repeat(524288),saved.replace('{"reviewDeskVersion"', '{"reviewDeskVersion":1,"reviewDeskVersion"'),
    saved.replace('"triage":{','"triage":{"__proto__":{},')]) assert.throws(()=>openWorkspace(bad));
});
test('Portfolio is atomic, bounded, and separates user evidence from examples',()=>{
  const many=Array.from({length:12},(_,i)=>entry('subject'+i));
  assert.equal(portfolioSummary(openWorkspace(saveWorkspace(many))).passed,300);
  for(const invalid of [[],[...many,entry('extra')],[entry('x'),entry('X')],[demoEntry(),entry('project')]]) {
    assert.throws(()=>saveWorkspace(invalid));
  }
  const entries=[entry('private01'),entry('private02','candidate')];
  const csv=csvReport(entries);
  assert.doesNotMatch(csv,/private|[=+@-]/i);
  assert.equal(csv.trimEnd().split('\r\n').length,51);
  const report=teamReport(entries);
  assert.equal(report.status,'FAIL');
  assert.equal(report.summary.blocked,1);
  assert.equal(report.summary.critical,1);
  assert.doesNotMatch(JSON.stringify(report),/private0/);
  assert.throws(()=>engagementScope(entries,'pilot'));
  assert.deepEqual(engagementScope(entries,'managed'),{requestVersion:1,
    projectCount:2,comparisonCount:0,target:'managed',evidence:'unverified'});
  assert.equal(engagementScope([demoEntry()],'pilot').evidence,'example');
});
test('Batch CI reads only bounded stdin, redacts names and distinguishes codes 0/1/2',()=>{
  const file=fileURLToPath(new URL('./batch.mjs',import.meta.url));
  const run=(input,...args)=>spawnSync(process.execPath,[file,...args],{
    input,encoding:'utf8',timeout:20000,maxBuffer:2097152,windowsHide:true,shell:false});
  for(const [x,n] of [[saveWorkspace([entry('Sentinel')]),0],
    [saveWorkspace([entry('Sentinel','candidate')]),1],['{"Sentinel":1}',2],
    [Buffer.from([0xff,0xfe]),2],[' '.repeat(524289),2]]) {
    const r=run(x);
    assert.equal(r.status,n);
    assert.equal(JSON.parse(r.stdout).status,['PASS','FAIL','ERROR'][n]);
    assert.doesNotMatch(r.stdout+r.stderr,/Sentinel/);
  }
  assert.equal(run('', '--url').status,2);
  const csv=run(saveWorkspace([entry('Sentinel','candidate')]),'--csv');
  assert.equal(csv.status,1);
  assert.match(csv.stdout,/^project,source,control/);
  assert.doesNotMatch(csv.stdout,/Sentinel/);
});
