#!/usr/bin/env node
// Deterministic, network-free build for this fixed set of portable ES modules.
// Each module has a separate scope. No package manager, dynamic code loader,
// runtime compiler or HTTP server is required in the delivered file.
import {readFileSync,writeFileSync,lstatSync,readdirSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
const self=fileURLToPath(import.meta.url);
const dir=dirname(self);
const portable=['../src/strict-json.mjs','../src/trace.mjs','../src/mcp-era-contract.mjs',
  'model.mjs','view.mjs','editor.mjs','app.mjs'];
const inventory=[...portable,'build.mjs','index.html','desk.css','font.css','OFL.txt',
  'README.md','desk.test.mjs','batch.mjs'];
const sha=(text,format='hex')=>createHash('sha256').update(text).digest(format);
function read(file) {
  if (!inventory.includes(file)) throw Error('Unlisted asset');
  const path=join(dir,file);
  const stat=lstatSync(path);
  if (!stat.isFile() || stat.size>150000) throw Error('Unexpected asset');
  const raw=readFileSync(path);
  return new TextDecoder('utf-8',{fatal:true}).decode(raw).replace(/\r\n/g,'\n');
}
function bundle() {
  const built=new Map();
  return portable.map((file,i)=>{
    const source=read(file);
    const names=[];
    const code=source.replace(/^import\s*\{([^}]+)\}\s*from\s*'([^']+)';/gm,(_,items,id)=>{
      if (!/^[\w,\s]+$/.test(items)) throw Error('Invalid import');
      const variable=built.get(resolve(dir,dirname(file),id));
      if (!variable) throw Error('Unexpected dependency');
      return 'const {'+items+'}='+variable+';';
    }).replace(/^export (const|function) (\w+)/gm,(_,kind,name)=>{
      names.push(name);
      return kind+' '+name;
    });
    if (/^\s*(?:import|export)\b/m.test(code)||/<\/script\b/i.test(code))
      throw Error('Nonportable source in '+file);
    const variable='module'+i;
    built.set(resolve(dir,file),variable);
    return 'const '+variable+'=(()=>{\n'+code+'\nreturn {'+names.join(',')+'};\n})();';
  }).join('\n');
}
export function buildDesk() {
  const style=read('font.css')+'\n'+read('desk.css');
  const script= "'use strict';\n"+bundle();
  new Script(script,{filename:'desk.js'}); // syntax only
  const csp=["default-src 'none'", "base-uri 'none'", "form-action 'none'",
    "connect-src 'none'", "font-src data:", "img-src data:",
    "style-src 'sha256-"+sha(style,'base64')+"'",
    "script-src 'sha256-"+sha(script,'base64')+"'"].join('; ');
  const html=read('index.html').replace('@@POLICY@@',()=>csp)
    .replace('@@STYLE@@',()=>style).replace('@@SCRIPT@@',()=>script)
    .replace('@@LICENSE@@',()=>read('OFL.txt').replaceAll('&','&amp;').replaceAll('<','&lt;'));
  if (/@@\w+@@/.test(html)||Buffer.byteLength(html)>300000) throw Error('Build bound');
  return html;
}

export function deskReceipt() {
  const actual=readdirSync(dir).sort();
  const expected=inventory.filter(f=>!f.startsWith('../')).sort();
  if (actual.join('\n')!==expected.join('\n')) throw Error('Desk inventory changed');
  const sources=inventory.map(file=>{
    read(file);
    const bytes=readFileSync(join(dir,file));
    return {file,bytes:bytes.length,sha256:sha(bytes)};
  });
  if (sources.reduce((n,r)=>n+r.bytes,0)>400000) throw Error('Source budget');
  const html=buildDesk();
  return {version:1,sources,htmlBytes:Buffer.byteLength(html),htmlSha256:sha(html),
    independentAudit:false,releaseApproved:false};
}
if (process.argv[1] && resolve(process.argv[1])===self) {
  if (process.argv.length!==3) throw Error('Supply one unused .html output path outside the desk folder.');
  const output=resolve(process.argv[2]);
  if (!output.endsWith('.html') || dirname(output)===dir) throw Error('Invalid output path');
  const receipt=deskReceipt();
  writeFileSync(output,buildDesk(),{flag:'wx'});
  process.stdout.write(JSON.stringify(receipt,null,2)+'\n');
}
