// File-only portfolio. All saved decisions are workflow hints. Recompute the
// control outcomes from strict evidence on every load, including local saves.
import {parseStrictJson} from '../src/strict-json.mjs';
import {parseReviewPacket,reviewContract,reviewExample} from '../src/mcp-era-contract.mjs';

export const MAX_PROJECTS=12;
export const MAX_WORKSPACE=524288;
export const TEAMS=Object.freeze(['none','platform','security','product','qa']);
export const STEPS=Object.freeze(['open','assigned','retest']);
const invalid=()=>{throw new TypeError('INVALID_DESK_INPUT');};
const rowShape=(x,fields)=>x!==null && typeof x==='object' && !Array.isArray(x) &&
  Object.keys(x).length===fields.length && fields.every(f=>Object.hasOwn(x,f));
const size=text=>new TextEncoder().encode(text).length;

export function makeEntry(text,previous=null) {
  const report=reviewContract(text,previous);
  const current=parseReviewPacket(text);
  const baseline=previous===null?null:parseReviewPacket(previous);
  return {current,baseline,report,triage:{}};
}

export function demoEntry(clean=false) {
  return makeEntry(JSON.stringify(reviewExample(clean?'clean':'candidate')),
    JSON.stringify(reviewExample(clean?'candidate':'baseline')));
}

export function updateEntry(entry,text,previous) {
  const next=makeEntry(text,previous);
  if (entry.current.subject!==next.current.subject || entry.current.source!==next.current.source)
    invalid();
  for (const row of next.report.checks) {
    if (!row.passed && Object.hasOwn(entry.triage,row.id))
      next.triage[row.id]={team:entry.triage[row.id].team,step:'open'};
  }
  return next;
}

function readEntry(record) {
  if (!rowShape(record,['current','baseline','triage'])) invalid();
  const entry=makeEntry(JSON.stringify(record.current),
    record.baseline===null?null:JSON.stringify(record.baseline));
  if (!record.triage || typeof record.triage!=='object' || Array.isArray(record.triage)) invalid();
  for (const [id,hint] of Object.entries(record.triage)) {
    if (!entry.report.checks.some(c=>!c.passed && c.id===id) ||
        !rowShape(hint,['team','step']) || !TEAMS.includes(hint.team) ||
        !STEPS.includes(hint.step)) invalid();
    entry.triage[id]={...hint};
  }
  return entry;
}

export function validatePortfolio(entries) {
  if (!Array.isArray(entries) || !entries.length || entries.length>MAX_PROJECTS ||
      new Set(entries.map(e=>e.current.subject.toLowerCase())).size!==entries.length ||
      new Set(entries.map(e=>e.current.source)).size!==1) invalid();
  return entries;
}

export function openWorkspace(text) {
  if (typeof text!=='string' || text.length>MAX_WORKSPACE || size(text)>MAX_WORKSPACE) invalid();
  const obj=parseStrictJson(text);
  if (!rowShape(obj,['reviewDeskVersion','entries']) || obj.reviewDeskVersion!==1 ||
      !Array.isArray(obj.entries) || obj.entries.length>MAX_PROJECTS) invalid();
  return validatePortfolio(obj.entries.map(readEntry));
}

export function saveWorkspace(entries) {
  const text=JSON.stringify({reviewDeskVersion:1,
    entries:entries.map(({current,baseline,triage})=>({current,baseline,triage}))});
  openWorkspace(text);
  return text;
}

export function portfolioSummary(entries) {
  validatePortfolio(entries);
  const tally={projects:entries.length,blocked:0,failed:0,passed:0,critical:0,
    added:0,retained:0,resolved:0,unverified:0,assigned:0,compared:0};
  for (const entry of entries) {
    const {report,triage}=entry;
    if (report.exitCode!==0) tally.blocked++;
    if (report.compared) tally.compared++;
    for (const key of ['failed','passed','added','retained','resolved','unverified'])
      tally[key]+=report.summary[key];
    for (const check of report.checks.filter(row=>!row.passed)) {
      if (check.severity==='critical') tally.critical++;
      if (triage[check.id] && triage[check.id].team!=='none') tally.assigned++;
    }
  }
  return tally;
}

// No subject, filenames or human text in machine exports. Rows identify
// project position within the exported batch. CSV only uses fixed tokens.
export function teamReport(entries) {
  const summary=portfolioSummary(entries);
  return {reviewDeskReportVersion:1,status:summary.blocked?'FAIL':'PASS',summary,
    entries:entries.map(({report,triage},index)=>({project:index+1,report,triage}))};
}
/** A buyer can request an estimate without disclosing aliases or results. */
export function engagementScope(entries,target) {
  const {projects,compared}=portfolioSummary(entries);
  if (!['pilot','managed'].includes(target) || (target==='pilot' && projects!==1)) invalid();
  return {requestVersion:1,projectCount:projects,comparisonCount:compared,target,
    evidence:entries[0].current.source==='example'?'example':'unverified'};
}
export function csvReport(entries) {
  const lines=[['project','source','control','result','severity','change','team','step']];
  for (const {project,report,triage} of teamReport(entries).entries) {
    for (const row of report.checks) {
      lines.push([project,report.evidence,row.id,row.passed?'PASS':'FAIL',
        row.passed?'':row.severity,row.change,triage[row.id]?.team??'none',
        row.passed?'':triage[row.id]?.step??'open']);
    }
    for (const id of report.unverified) {
      lines.push([project,report.evidence,id,'UNVERIFIED','high','unverified','none','retest']);
    }
  }
  if (!lines.every(line=>line.every(cell=>/^[A-Za-z0-9._]*$/.test(String(cell))))) invalid();
  return lines.map(line=>line.join(',')).join('\r\n')+'\r\n';
}

export function taskText(row) {
  return ['[MCP] '+row.label+' · '+row.id,'Priority '+row.severity,
    'Observation — '+row.observation,'Correction — '+row.remediation,
    'Repeat the review with the same subject, policy and case numbers.',
    'Evidence covers an offline packet only. Confirm the result in your environment.'].join('\n');
}
