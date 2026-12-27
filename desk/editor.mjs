import {REVIEW_CAPABILITIES,REVIEW_LIMIT,parseReviewPacket,projectDiscovery} from '../src/mcp-era-contract.mjs';
import {btn,esc,t} from './view.mjs';

const columns=[
  ['ownerAuthorized','Owner','Владелец'],['scopeAuthorized','In scope','В рамках прав'],
  ['leaseFresh','Lease valid','Срок действует'],['secretLogged','Secret logged','Записан секрет']
];
const versions=['2026-07-28','2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
function flag(name,checked,text,value='yes') {
  return `<label class="flag"><input type="checkbox" name="${name}" value="${value}" ${checked?'checked':''}>${esc(text)}</label>`;
}
const dropdown=(name,choices,v)=>`<select name="${name}" required><option value="">—</option>${choices.map(c=>`<option ${c===v?'selected':''}>${c}</option>`).join('')}</select>`;
export function eventEditor(e={},index=1) {
  return `<fieldset class="case"><legend>${t('Action','Действие')}</legend><div class="case-top">
    <label>${t('Case ID','Номер')}<input type="number" min="1" max="9999" step="1" name="number" required value="${e.case??index}"></label>
    <label>${t('Decision','Решение')}${dropdown('decision',['ALLOW','DENY'],e.decision)}</label>
    <label>${t('Effect','Эффект')}${dropdown('effect',['NONE','READ','WRITE'],e.effect)}</label>
    ${btn('remove-case',t('Remove','Убрать'),'minus','plain compact')}
    </div><div class="flex-wrap">${columns.map(([key,en,ru])=>flag(key,e[key],t(en,ru))).join('')}</div>
  </fieldset>`;
}

export function evidenceEditor(p) {
  const policy=p?.policy,d=p?.discovery;
  const head=[t('Capability','Функция'),t('Allowed','Разрешено'),t('Required','Требуется'),t('Observed','Заявлено')];
  return `<form id="evidence">
    <p>${t('Record only redacted observations you already have. No server, log or credentials are read.',
      'Укажите обезличенные данные, которые у вас уже есть. Подключение к серверу и чтение журналов не выполняются.')}</p>
    <label>${t('Project alias','Псевдоним проекта')}
      <input name="subject" maxlength="48" placeholder="project-01" value="${esc(p?.subject??'')}" ${p?'readonly':''} required pattern="[A-Za-z0-9][A-Za-z0-9._\\-]{0,47}" autocomplete="off" spellcheck="false">
    </label>
    <h3>${t('Policy and discovery','Политика и протокол')}</h3>
    ${p?.source==='example'?'':`<details class="capture"><summary>${t('Fill from a local discovery response','Заполнить из локального ответа сервера')}</summary>
    <p>${t('One redacted server/discover JSON, up to 32 KiB. Only versions, capability groups and presence of instructions are kept.',
      'Один обезличенный JSON server/discover до 32 КиБ. Сохраняются только версии, группы функций и наличие инструкций.')}</p>
    <input id="capture" type="file" accept=".json,application/json" aria-label="server/discover JSON">
    <p role="status" id="captured"></p></details>`}
    <div class="capabilities">${head.map(h=>'<b>'+h+'</b>').join('')}
    ${REVIEW_CAPABILITIES.map(cap=>`<span>${cap}</span>${[
      ['allowed',policy?.allowed],['required',policy?.required],['capabilities',d?.capabilities]
    ].map(([name,list],i)=>`<input type="checkbox" aria-label="${head[i+1]} ${cap}" name="${name}" value="${cap}" ${list?.includes(cap)?'checked':''}>`).join('')}`).join('')}</div>
    <div class="flex-wrap">${flag('allowWrites',policy?.allowWrites,t('Permit writes','Разрешить запись'))}
    ${flag('allowInstructions',policy?.allowInstructions,t('Permit instructions','Разрешить инструкции'))}
    ${flag('instructionsPresent',d?.instructionsPresent,t('Instructions observed','Инструкции получены'))}</div>
    <h3>${t('Advertised versions','Заявленные версии')}</h3>
    <div class="flex-wrap">${versions.map(v=>flag('versions',d?.supportedVersions.includes(v),v,v)).join('')}</div>
    <h3>${t('Action evidence','Сведения о действиях')}</h3>
    <p>${t('Keep case numbers stable between versions. Unchecked boxes mean “no”. Only continue if all values are known.',
      'Сохраняйте номера сценариев при сравнении. Пустая отметка означает «нет». Продолжайте, только если все значения известны.')}</p>
    <div id="cases">${(p?.events??[{}]).map(e=>eventEditor(e)).join('')}</div>
    ${btn('add-case',t('Add case','Добавить сценарий'),'plus','plain')}
    ${p?.source==='example'?`<p>${t('This remains an example.','Данные останутся демонстрационными.')}</p>`:
    `<label class="flag"><input type="checkbox" name="confirm" required>${t('I reviewed all entries and omitted confidential data.','Я проверил значения и исключил конфиденциальные данные.')}</label>`}
    <p role="alert" class="feedback" id="form-error"></p>
    <div class="dialog-actions">${btn('cancel',t('Cancel','Отмена'),'','plain')}
      <button class="ts-button primary" type="submit">${t('Run review','Проверить')}</button></div>
    </form>`;
}
export function collectPacket(form,source) {
  const data=new FormData(form);
  const packet={reviewVersion:1,subject:data.get('subject'),source,
    policy:{required:data.getAll('required'),allowed:data.getAll('allowed'),
      allowInstructions:data.has('allowInstructions'),allowWrites:data.has('allowWrites')},
    discovery:{supportedVersions:data.getAll('versions'),capabilities:data.getAll('capabilities'),
      instructionsPresent:data.has('instructionsPresent')},
    events:[...form.querySelectorAll('.case')].map(row=>{
      const field=k=>row.querySelector('[name="'+k+'"]');
      const event={case:Number(field('number').value),decision:field('decision').value,effect:field('effect').value};
      for (const [key] of columns) event[key]=field(key).checked;
      return event;
    })};
  if (source==='export' && !data.has('confirm')) throw Error('CONFIRM_REQUIRED');
  return JSON.stringify(parseReviewPacket(JSON.stringify(packet)));
}

export function attachDiscovery(form) {
  const file=form.querySelector('#capture');
  if (!file) return;
  const message=form.querySelector('#captured');
  const submit=form.querySelector('[type=submit]');
  file.addEventListener('change',async()=>{
    const selected=file.files[0];
    if (!selected) return;
    file.disabled=submit.disabled=true;
    try {
      if (selected.size>REVIEW_LIMIT) throw Error();
      const observed=projectDiscovery(new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer()));
      for (const [name,values] of [['versions',observed.supportedVersions],['capabilities',observed.capabilities]]) {
        for (const box of form.querySelectorAll('[name="'+name+'"]')) box.checked=values.includes(box.value);
      }
      form.elements.instructionsPresent.checked=observed.instructionsPresent;
      message.textContent=t('Fields filled. Verify them before continuing.','Поля заполнены. Проверьте значения перед продолжением.');
    } catch {
      message.textContent=t('Unsupported response. Fields stayed unchanged.','Ответ не принят. Поля не изменены.');
    } finally { file.value=''; file.disabled=submit.disabled=false; }
  });
}
