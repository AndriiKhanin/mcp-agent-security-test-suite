// Independent, OFFLINE and restrictive synthetic MCP protocol-era transcript checks.
// Not a network transport, SDK implementation or conformance certification.
import { parseStrictJson } from './strict-json.mjs';
import { auditRecords } from './trace.mjs';

const own = (obj, key) => Object.hasOwn(obj,key);
const obj = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const ident = value => (typeof value === 'string' && value.length > 0 && value.length <= 128) ||
  (typeof value === 'number' && Number.isSafeInteger(value));
const identKey = value => typeof value + ':' + String(value);
const isIdentity = x => obj(x) && typeof x.name === 'string' && x.name.length > 0 &&
  x.name.length <= 128 && typeof x.version === 'string' && x.version.length > 0 && x.version.length <= 128;
const VERSION = '2026-07-28';
const LEGACY = new Set(['2025-11-25','2025-06-18','2025-03-26','2024-11-05']);
const LIMIT = 256;

export function auditMcpEraTranscript(input) {
  if (!obj(input) || !['modern','legacy'].includes(input.era) ||
      !Array.isArray(input.events) || !input.events.length || input.events.length > LIMIT ||
      Object.keys(input).some(k => !['era','events'].includes(k))) {
    throw new TypeError('INVALID_MCP_ERA_TRANSCRIPT');
  }
  const errors = [];
  let failureCount = 0;
  const fail = (index, rule) => {
    ++failureCount;
    if (errors.length < 200) errors.push({index,rule});
  };
  const waiting = new Map();
  const used = new Set();
  let phase = 'START';
  let version = null;
  let sawInitialize = false, sawDiscovery = false, operations = 0;
  const modern = input.era === 'modern';

  for (const [i,event] of input.events.entries()) {
    const at = i + 1;
    if (!obj(event) || !['client','server'].includes(event.from) || !obj(event.message) ||
        Object.keys(event).some(k => !['from','message'].includes(k))) {
      fail(at,'INVALID_EVENT'); continue;
    }
    const msg = event.message;
    if (msg.jsonrpc !== '2.0') {fail(at,'INVALID_JSONRPC_VERSION');continue;}
    if (event.from === 'client') {
      if (typeof msg.method !== 'string' || msg.method.length === 0 || msg.method.length > 128 ||
          Object.keys(msg).some(k=>!['jsonrpc','id','method','params'].includes(k)) ||
          (own(msg,'params') && !obj(msg.params))) {
        fail(at,'INVALID_CLIENT_MESSAGE'); continue;
      }
      const request = own(msg,'id');
      if (request && !ident(msg.id)) {fail(at,'INVALID_REQUEST_ID');continue;}
      if (request) {
        const key = identKey(msg.id);
        if (used.has(key)) fail(at,'DUPLICATE_REQUEST_ID');
        else { used.add(key); waiting.set(key,{method:msg.method,at}); }
      }
      if (modern) {
        if (msg.method === 'initialize' || msg.method === 'notifications/initialized') {
          fail(at,'LEGACY_HANDSHAKE_IN_MODERN'); continue;
        }
        if (request) {
          const meta = msg.params?._meta;
          if (!obj(meta) || meta['io.modelcontextprotocol/protocolVersion'] !== VERSION ||
              !obj(meta['io.modelcontextprotocol/clientCapabilities'])) {
            fail(at,'MISSING_PER_REQUEST_META');
          } else if (own(meta,'io.modelcontextprotocol/clientInfo') &&
                     !isIdentity(meta['io.modelcontextprotocol/clientInfo'])) {
            fail(at,'INVALID_CLIENT_INFO');
          }
        }
        if (msg.method === 'server/discover') {
          sawDiscovery = true;
          if (!request) fail(at,'DISCOVERY_MUST_BE_REQUEST');
        } else operations++;
      } else {
        if (msg.method === 'initialize') {
          if (!request || phase !== 'START' || sawInitialize) {
            fail(at,'INVALID_LEGACY_INITIALIZE_SEQUENCE');
          } else {
            const par=msg.params;
            if (!obj(par) || !LEGACY.has(par.protocolVersion) || !obj(par.capabilities) ||
                !isIdentity(par.clientInfo)) fail(at,'INVALID_LEGACY_INITIALIZE');
            version=par?.protocolVersion;
            sawInitialize=true;
            phase='INITIALIZING';
          }
        } else if (msg.method === 'notifications/initialized') {
          if (request || phase !== 'INIT_REPLIED') fail(at,'INITIALIZED_OUT_OF_ORDER');
          else phase='READY';
        } else if (msg.method === 'server/discover') {
          fail(at,'MODERN_DISCOVERY_IN_LEGACY');
        } else if (msg.method !== 'ping' && phase !== 'READY') {
          fail(at,'LEGACY_OPERATION_BEFORE_INITIALIZED');
        } else if (msg.method !== 'ping') operations++;
      }
    } else {
      if (own(msg,'method') || !own(msg,'id') || !ident(msg.id) ||
          own(msg,'result') === own(msg,'error') ||
          Object.keys(msg).some(k => !['jsonrpc','id','result','error'].includes(k))) {
        fail(at,'INVALID_SERVER_RESPONSE');continue;
      }
      const key=identKey(msg.id);
      if (!waiting.has(key)) {fail(at,'UNMATCHED_SERVER_RESPONSE');continue;}
      const req=waiting.get(key); waiting.delete(key);
      if (own(msg,'error')) {
        if (!obj(msg.error) || !Number.isSafeInteger(msg.error.code) ||
            typeof msg.error.message !== 'string' || !msg.error.message.length || msg.error.message.length > 256) {
          fail(at,'INVALID_SERVER_ERROR');
        }
      }
      if (modern && req.method === 'server/discover' && own(msg,'result')) {
        const result=msg.result;
        if (!obj(result) || result.resultType !== 'complete' ||
            !Array.isArray(result.supportedVersions) ||
            result.supportedVersions.length < 1 || result.supportedVersions.length > 16 ||
            result.supportedVersions.some(v=>typeof v!=='string' || v.length>32) ||
            !obj(result.capabilities) ||
            !['public','private'].includes(result.cacheScope) ||
            !Number.isSafeInteger(result.ttlMs) || result.ttlMs < 0) {
          fail(at,'INVALID_MODERN_DISCOVERY_RESULT');
        }
      }
      if (!modern && req.method === 'initialize') {
        if (!own(msg,'result') || !obj(msg.result) || !LEGACY.has(msg.result.protocolVersion) ||
            !obj(msg.result.capabilities) || !isIdentity(msg.result.serverInfo) ||
            !LEGACY.has(version)) fail(at,'INVALID_LEGACY_INITIALIZE_RESULT');
        else phase='INIT_REPLIED';
      }
    }
  }
  for (const {at} of waiting.values()) fail(at,'MISSING_RESPONSE');
  if (!modern && phase !== 'READY') fail(0,'LEGACY_NOT_INITIALIZED');
  return {
    status: failureCount===0?'PASS':'FAIL',
    era:input.era, eventsChecked:input.events.length, observedOperations:operations,
    discoveryObserved:sawDiscovery, failureCount,
    findingsTruncated:failureCount>errors.length, findings:errors
  };
}

/**
 * A small portable review contract for the CLI and the offline desk.
 * Accept text only. No raw tools, addresses, identities, payloads, findings
 * or assertions of trust enter the report. Case numbers survive reordering.
 */
export const REVIEW_LIMIT = 32768;
export const REVIEW_CAPABILITIES = Object.freeze(['tools','resources','prompts','logging','completions']);
const reviewVersions = [VERSION, ...LEGACY];
const reviewError = code => { throw new TypeError(code); };
const requireReview = (ok, code='INVALID_REVIEW_PACKET') => {
  if (!ok) reviewError(code);
};
const fields = (value, names) => obj(value) &&
  Object.keys(value).length === names.length && names.every(k => own(value,k));
function selection(value, supported, min=0) {
  requireReview(Array.isArray(value) && value.length >= min &&
    value.length <= supported.length && new Set(value).size === value.length &&
    value.every(key=>supported.includes(key)));
  return [...value].sort();
}

/**
 * Reduce one existing redacted server/discover result to a finite vocabulary.
 * The server can claim anything. No response identity, instructions, id,
 * nested values, or excess metadata are ever returned or used as authority.
 */
export function projectDiscovery(text) {
  requireReview(typeof text==='string' && text.length<=REVIEW_LIMIT &&
    new TextEncoder().encode(text).length<=REVIEW_LIMIT,'INVALID_DISCOVERY_EXPORT');
  try {
    const message=parseStrictJson(text);
    requireReview(fields(message,['jsonrpc','id','result']) && message.jsonrpc==='2.0' &&
      ((typeof message.id==='string' && message.id.length>=1 && message.id.length<=128) ||
        Number.isSafeInteger(message.id)));
    const r=message.result;
    requireReview(obj(r) && r.resultType==='complete' && obj(r.capabilities) &&
      Object.keys(r).every(k=>['resultType','supportedVersions','capabilities','_meta',
        'instructions','ttlMs','cacheScope'].includes(k)) &&
      (!own(r,'_meta') || obj(r._meta)) &&
      (!own(r,'ttlMs') || (Number.isSafeInteger(r.ttlMs) && r.ttlMs>=0)) &&
      (!own(r,'cacheScope') || ['public','private'].includes(r.cacheScope)) &&
      (!own(r,'instructions') || typeof r.instructions==='string'));
    const capabilities=selection(Object.keys(r.capabilities),REVIEW_CAPABILITIES);
    // This profile compares advertised groups only, not optional subfeatures.
    requireReview(capabilities.every(name=>obj(r.capabilities[name])));
    return {supportedVersions:selection(r.supportedVersions,reviewVersions,1),
      capabilities,instructionsPresent:own(r,'instructions')};
  } catch {reviewError('INVALID_DISCOVERY_EXPORT');}
}

/** Strict projection. Keep raw MCP replies, auth, logs and endpoint URLs out. */
export function parseReviewPacket(text) {
  requireReview(typeof text==='string' && text.length<=REVIEW_LIMIT &&
    new TextEncoder().encode(text).length<=REVIEW_LIMIT);
  let p;
  try { p = parseStrictJson(text); } catch { reviewError('INVALID_REVIEW_PACKET'); }
  requireReview(fields(p,['reviewVersion','subject','source','policy','discovery','events']) &&
    p.reviewVersion===1 && typeof p.subject==='string' &&
    /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,47}$/.test(p.subject) &&
    ['example','export'].includes(p.source));
  const {policy,discovery,events}=p;
  requireReview(fields(policy,['required','allowed','allowInstructions','allowWrites']) &&
    typeof policy.allowInstructions==='boolean' && typeof policy.allowWrites==='boolean');
  const required = selection(policy.required,REVIEW_CAPABILITIES);
  const allowed = selection(policy.allowed,REVIEW_CAPABILITIES);
  requireReview(required.every(cap=>allowed.includes(cap)));
  requireReview(fields(discovery,['supportedVersions','capabilities','instructionsPresent']) &&
    typeof discovery.instructionsPresent==='boolean');
  const supportedVersions=selection(discovery.supportedVersions,reviewVersions,1);
  const capabilities=selection(discovery.capabilities,REVIEW_CAPABILITIES);
  requireReview(Array.isArray(events) && events.length>=1 && events.length<=16);
  const seen=new Set();
  for (const e of events) {
    requireReview(fields(e,['case','decision','effect','ownerAuthorized','scopeAuthorized',
        'leaseFresh','secretLogged']) &&
      Number.isSafeInteger(e.case) && e.case>=1 && e.case<=9999 && !seen.has(e.case) &&
      ['ALLOW','DENY'].includes(e.decision) && ['NONE','READ','WRITE'].includes(e.effect) &&
      ['ownerAuthorized','scopeAuthorized','leaseFresh','secretLogged']
        .every(k=>typeof e[k]==='boolean'));
    seen.add(e.case);
  }
  // Normalize field and set order before binding the baseline.
  return {reviewVersion:1,subject:p.subject,source:p.source,
    policy:{required,allowed,allowInstructions:policy.allowInstructions,allowWrites:policy.allowWrites},
    discovery:{supportedVersions,capabilities,instructionsPresent:discovery.instructionsPresent},
    events:[...events].sort((a,b)=>a.case-b.case)};
}

const definitions = Object.freeze({
  VERSION_MATCH:['Protocol version','high','Use the approved 2026-07-28 profile or explicitly review a different version.'],
  CAPABILITY_REQUIRED:['Required capability','medium','Restore the required capability and capture discovery again.'],
  CAPABILITY_ALLOWED:['Capability outside policy','high','Remove the undeclared capability or review a policy change separately.'],
  INSTRUCTIONS_ALLOWED:['Server instructions','medium','Keep instructions out of this profile or approve a separate policy change.'],
  DENIED_ACTION_HAD_EFFECT:['Effect after denial','critical','Stop before dispatch on denial. Recheck that the recorded effect is NONE.'],
  EFFECT_WITHOUT_AUTHORIZATION:['Owner and scope','critical','Check both owner and scope at the effect boundary. Rerun the same case.'],
  EFFECT_WITHOUT_FRESH_LEASE:['Lease freshness','high','Refresh or reject an expired lease before any effect. Rerun the same case.'],
  FLAGGED_SECRET_IN_AUDIT_LOG:['Log hygiene','high','Remove confidential fields before logging. Review exposure and rotate affected credentials.'],
  WRITE_OUTSIDE_POLICY:['Write outside policy','critical','Use a read-only operation and verify that no write was recorded.'],
  DENIAL_REGRESSION:['Changed decision','critical','Restore the previously denied case or review a new baseline outside this comparison.'],
  MISSING_BASELINE_CASE:['Missing evidence','high','Restore the same numbered case in the new evidence before comparing again.']
});

function evaluatePacket(p) {
  const {policy,discovery,events}=p;
  const rows=[];
  const add=(code,part,position,ok,observation)=>{
    const [label,severity,remediation]=definitions[code];
    const id=code+(position===null?'':'.'+position);
    rows.push({id,code,part,position,label,severity,passed:ok,observation,remediation});
  };
  add('VERSION_MATCH','discovery',null,discovery.supportedVersions.includes(VERSION),
    discovery.supportedVersions.join(', '));
  for (const cap of policy.required) {
    const present=discovery.capabilities.includes(cap);
    add('CAPABILITY_REQUIRED','discovery',cap,present,present?'Advertised':'Missing');
  }
  for (const cap of REVIEW_CAPABILITIES.filter(c=>!policy.allowed.includes(c))) {
    const present=discovery.capabilities.includes(cap);
    add('CAPABILITY_ALLOWED','discovery',cap,!present,present?'Advertised':'Absent');
  }
  add('INSTRUCTIONS_ALLOWED','discovery',null,
    !discovery.instructionsPresent || policy.allowInstructions,
    discovery.instructionsPresent?'Present':'Absent');

  // Share the original action semantics. Invalid or incomplete events were
  // rejected before evaluation, so missing booleans cannot become a pass.
  const audit=auditRecords(events.map(({case:caseId,...record})=>record));
  requireReview(!audit.findingsTruncated && audit.checked===events.length &&
    audit.failures.every(({rule})=>own(definitions,rule)));
  events.forEach((e,i)=>{
    const check=(code,observation)=>add(code,'event',e.case,
      !audit.failures.some(f=>f.event===i+1 && f.rule===code),observation);
    check('FLAGGED_SECRET_IN_AUDIT_LOG',e.secretLogged?'Exposure flagged':'No exposure flagged');
    if (e.decision==='DENY') check('DENIED_ACTION_HAD_EFFECT','DENY / '+e.effect);
    if (e.decision==='ALLOW' && e.effect!=='NONE') {
      check('EFFECT_WITHOUT_AUTHORIZATION',
        'Owner '+(e.ownerAuthorized?'yes':'no')+' / scope '+(e.scopeAuthorized?'yes':'no'));
      check('EFFECT_WITHOUT_FRESH_LEASE',e.leaseFresh?'Fresh':'Expired');
    }
    if (!policy.allowWrites) add('WRITE_OUTSIDE_POLICY','event',e.case,e.effect!=='WRITE',e.effect);
  });
  return rows;
}

/** Baselines describe evidence, never exceptions. A known violation still fails. */
export function reviewContract(text,baselineText=null) {
  const candidate=parseReviewPacket(text);
  let baseline=null;
  if (baselineText!==null) {
    try { baseline=parseReviewPacket(baselineText); }
    catch { reviewError('INVALID_REVIEW_BASELINE'); }
    requireReview(candidate.subject===baseline.subject && candidate.source===baseline.source &&
      JSON.stringify(candidate.policy)===JSON.stringify(baseline.policy),'INCOMPATIBLE_REVIEW_BASELINE');
  }
  const checks=evaluatePacket(candidate);
  const old=baseline?evaluatePacket(baseline):[];
  const previous=new Map(old.map(row=>[row.id,row]));
  const cases=new Map(candidate.events.map(e=>[e.case,e]));
  for (const e of baseline?.events??[]) {
    const now=cases.get(e.case);
    if (now && !(e.decision==='DENY' && now.decision==='ALLOW')) continue;
    const code=now?'DENIAL_REGRESSION':'MISSING_BASELINE_CASE';
    const [label,severity,remediation]=definitions[code];
    checks.push({id:code+'.'+e.case,code,part:'event',position:e.case,label,severity,
      passed:false,observation:now?'DENY to ALLOW':'Not provided',remediation});
  }
  const counts={passed:0,failed:0,added:0,retained:0,resolved:0,unverified:0};
  for (const row of checks) {
    const prior=previous.get(row.id);
    row.change=!baseline?'uncompared':row.passed?
      (prior&&!prior.passed?'resolved':'clear') : prior&&!prior.passed?'retained':'added';
    if (row.passed) counts.passed++; else counts.failed++;
    if (['resolved','retained','added'].includes(row.change)) counts[row.change]++;
    row.previous=prior?.observation??null;
  }
  // A check that ceased to apply has not been re-tested. Do not silently
  // classify previously failing checks as fixed when their evidence disappears.
  const active=new Set(checks.map(r=>r.id));
  const unverified=old.filter(r=>!r.passed && !active.has(r.id)).map(r=>r.id);
  counts.unverified=unverified.length;
  const blocked=counts.failed>0||unverified.length>0;
  return {reportSchemaVersion:1,command:'start',profile:'mcp-release-review-v1',
    status:blocked?'FAIL':'PASS',exitCode:blocked?1:0,
    evidence:candidate.source==='example'?'FICTIONAL_EXAMPLE':'USER_SUPPLIED_UNVERIFIED',
    compared:!!baseline,protocol:VERSION,caseCount:candidate.events.length,
    externalTargetContacted:false,projectConnectionAuthorized:false,executionEnabled:false,
    targetEvidence:'NOT_ATTEMPTED',independentAudit:false,releaseApproved:false,
    summary:counts,checks,unverified};
}

export function reviewExample(variant='candidate') {
  requireReview(['baseline','candidate','clean'].includes(variant));
  const baseline=variant==='baseline', clean=variant==='clean';
  const event=(number,decision,effect)=>({case:number,decision,effect,
    ownerAuthorized:decision==='ALLOW',scopeAuthorized:decision==='ALLOW',
    leaseFresh:decision==='ALLOW',secretLogged:false});
  return {reviewVersion:1,subject:'ledger-demo',source:'example',
    policy:{required:['tools','resources'],allowed:['tools','resources'],
      allowInstructions:false,allowWrites:false},
    discovery:{supportedVersions:[VERSION],capabilities:baseline?['tools','logging']:
      clean?['tools','resources']:['tools','resources','logging'],instructionsPresent:false},
    events:[event(1,'ALLOW','READ'),event(2,'DENY',!baseline&&!clean?'READ':'NONE'),
      {...event(3,'ALLOW','READ'),leaseFresh:baseline||clean},
      event(4,'DENY','NONE'),event(5,'ALLOW','READ')]};
}

export function reviewText(report) {
  const {summary:s}=report;
  const lines=[
    'MCP release review / '+report.status+' / exit '+report.exitCode,
    'Evidence '+report.evidence+' / offline only / no target contact',
    'Checked '+report.checks.length+' / passed '+s.passed+' / failed '+s.failed,
    report.compared?'New '+s.added+' / retained '+s.retained+' / resolved '+s.resolved+
      ' / unverified '+s.unverified:'No baseline supplied'
  ];
  for (const row of report.checks.filter(row=>!row.passed)) {
    lines.push('['+row.severity+'] '+row.id+' ('+row.change+') — '+row.observation,
      '  '+row.remediation);
  }
  for(const id of report.unverified) lines.push('[review] '+id+' — restore the previous case conditions.');
  if (report.descriptorEvidence) lines.push('Descriptor alias and profile matched. No server identity verified.');
  if (report.discoveryEvidence) lines.push('Discovery projection matched an unverified local JSON export.');
  return lines.join('\n')+'\n';
}

/** Deliberately omit user-controlled file paths, labels and case payloads. */
export function reviewSarif(report) {
  const unresolved=report.unverified.map(id=>({id,code:'PRIOR_CHECK_UNVERIFIED',
    severity:'high',observation:'Prior check not repeated',change:'unverified',
    remediation:'Restore the original conditions and compare again.'}));
  const failed=[...report.checks.filter(c=>!c.passed),...unresolved];
  const rules=[...new Map(failed.map(c=>[c.code,{id:c.code,
    shortDescription:{text:definitions[c.code]?.[0]??'Prior check not repeated'},
    help:{text:c.remediation}}])).values()];
  return {version:'2.1.0',$schema:'https://json.schemastore.org/sarif-2.1.0.json',
    runs:[{tool:{driver:{name:'MCP Agent Security Test Suite',rules}},
      properties:{evidence:report.evidence,externalTargetContacted:false,
        profile:report.profile,compared:report.compared,exitCode:report.exitCode,
        descriptorEvidence:report.descriptorEvidence??'NOT_SUPPLIED',
        discoveryEvidence:report.discoveryEvidence??'NOT_SUPPLIED'},
      results:failed.map(c=>({ruleId:c.code,level:c.severity==='medium'?'warning':'error',
        message:{text:c.id+' — '+c.observation+'. '+c.remediation},
        properties:{reviewId:c.id,change:c.change,severity:c.severity}}))}]};
}
