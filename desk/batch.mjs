#!/usr/bin/env node
// CI accepts a saved workspace on stdin only. A case's workflow status
// can never override an evidence failure or a missing baseline check.
import {openWorkspace,teamReport,csvReport,MAX_WORKSPACE} from './model.mjs';

async function readStdin() {
  const chunks=[];
  let bytes=0;
  if (process.stdin.isTTY) throw Error();
  const timer=setTimeout(()=>process.stdin.destroy(new Error('DEADLINE')),10000);
  try {
    for await (const chunk of process.stdin) {
      bytes+=chunk.length;
      if (bytes>MAX_WORKSPACE) throw Error();
      chunks.push(chunk);
    }
    return new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
  } finally {clearTimeout(timer);}
}
try {
  const args=process.argv.slice(2);
  if (args.length>1 || (args.length===1 && args[0]!=='--csv')) throw Error();
  const entries=openWorkspace(await readStdin());
  const result=teamReport(entries);
  process.stdout.write(args.length?csvReport(entries):JSON.stringify(result)+'\n');
  process.exitCode=result.status==='PASS'?0:1;
} catch {
  process.stdout.write(JSON.stringify({status:'ERROR',exitCode:2,
    errorCode:'EXPECTED_BOUNDED_WORKSPACE_ON_STDIN'})+'\n');
  process.exitCode=2;
}
