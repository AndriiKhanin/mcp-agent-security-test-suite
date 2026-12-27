import {TEAMS,STEPS,portfolioSummary} from './model.mjs';

export const t=(en,ru)=>document.documentElement.lang==='ru'?ru:en;
export const esc=value=>String(value).replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[c]);
const paths={
  check:'M5 12l4 4L19 6',
  close:'M6 6l12 12M6 18L18 6',
  down:'M6 9l6 6 6-6',
  arrow:'M9 5l7 7-7 7',
  back:'M15 5l-7 7 7 7',
  warning:'M12 7v6m0 4h.01M12 2l10 19H2z',
  upload:'M4 16v4h16v-4M12 16V4M6 10l6-6 6 6',
  'export':'M4 16v4h16v-4M12 4v12M6 10l6 6 6-6',
  copy:'M9 9h11v12H9zM15 5V3H4v12h2',
  save:'M5 3h12l4 4v14H3V3h2m2 0v7h9V3M7 21v-7h10v7',
  pen:'M4 16L17 3l4 4-13 13-5 1zM14 6l4 4',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  board:'M3 4h18v16H3zM11 4v16M3 10h8M3 15h8',
  stack:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  shield:'M12 2l8 3v6c0 5-3 8-8 11-5-3-8-6-8-11V5zM8 11l3 3 5-5',
  clean:'M4 9a9 9 0 1 1 1 9M4 3v6h6',
  plus:'M4 12h16M12 4v16',minus:'M5 12h14',
  print:'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1',
  folder:'M2 6V4h7l3 3h10v13H2z'
};
export const icon=id=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id]}"/></svg>`;
export const btn=(action,title,mark='',kind='',extra='')=>`<button type="button" class="${kind}" data-action="${action}" ${extra}>${mark?icon(mark):''}${title}</button>`;
export const choice=(items,v,name,display=x=>x)=>`<select aria-label="${esc(name)}" name="${esc(name)}">${items.map(item=>`<option value="${esc(item)}" ${item===v?'selected':''}>${esc(display(item))}</option>`).join('')}</select>`;
const dict={
  critical:['Critical','Критично'],high:['High','Высокий'],medium:['Medium','Средний'],
  retained:['Recurring','Повторно'],added:['New','Новое'],resolved:['Fixed','Исправлено'],
  clear:['Passed','Пройдено'],uncompared:['No baseline','Без сравнения'],
  none:['Unassigned','Не назначено'],platform:['Platform','Платформа'],
  product:['Product','Продукт'],qa:['QA','Тестирование'],security:['Security','Безопасность'],
  open:['Open','Открыто'],assigned:['In progress','В работе'],retest:['Retest','Перепроверить'],
  unverified:['Needs evidence','Нет данных']
};
export const word=x=>dict[x]?t(...dict[x]):x;
const rubook={
  VERSION_MATCH:['Версия протокола','Проверьте поддержку версии 2026-07-28 или отдельно согласуйте смену версии.'],
  CAPABILITY_REQUIRED:['Обязательная функция','Восстановите обязательную функцию и повторите сбор сведений.'],
  CAPABILITY_ALLOWED:['Функция вне политики','Исключите незаявленную функцию или отдельно согласуйте изменение политики.'],
  INSTRUCTIONS_ALLOWED:['Инструкции сервера','Исключите инструкции сервера из этого профиля или согласуйте новую политику.'],
  DENIED_ACTION_HAD_EFFECT:['Действие после запрета','Прервите обработку до отправки команды. При запрете ожидается эффект NONE.'],
  EFFECT_WITHOUT_AUTHORIZATION:['Владелец и объём прав','Перед действием проверьте владельца и объём прав. Повторите тот же сценарий.'],
  EFFECT_WITHOUT_FRESH_LEASE:['Срок разрешения','Обновите разрешение или отклоните действие до его выполнения. Повторите проверку.'],
  FLAGGED_SECRET_IN_AUDIT_LOG:['Данные в журнале','Удалите конфиденциальные поля из журналов и проверьте, какие данные раскрыты.'],
  WRITE_OUTSIDE_POLICY:['Запись вне политики','Используйте режим чтения. Убедитесь, что запись не произошла.'],
  DENIAL_REGRESSION:['Изменилось решение','Верните запрет или отдельно согласуйте новую базовую версию.'],
  MISSING_BASELINE_CASE:['Пропущен сценарий','Восстановите предыдущий номер сценария и повторите сравнение.'],
  PRIOR_CHECK_UNVERIFIED:['Проверка не повторена','Восстановите прежние условия и повторите проверку.']
};
export function label(r) { return t(r.label,rubook[r.code]?.[0]??r.label); }
export function remedy(r) { return t(r.remediation,rubook[r.code]?.[1]??r.remediation); }
function scope(r) {
  return r.part==='event'?t('Case ','Сценарий ')+r.position:
    r.position??t('Discovery','Протокол');
}
function observation(v) {
  const values={'Advertised':'Заявлена','Missing':'Отсутствует','Absent':'Отсутствует','Present':'Есть',
    'Expired':'Истекло','Fresh':'Действует','Exposure flagged':'Отмечено раскрытие',
    'No exposure flagged':'Нет отметки о раскрытии','Not provided':'Нет данных',
    'Not repeated':'Не проверено','DENY to ALLOW':'DENY → ALLOW'};
  return t(v,values[v]??v?.replace('Owner ','Владелец ').replace('scope ','права ').replaceAll('yes','да').replaceAll('no','нет'));
}
export function evidenceLabel(entry) {
  return entry.current.source==='example'?t('Example data','Демо-данные'):
    t('Supplied evidence · unverified','Загруженные данные · не подтверждены');
}
export function orderedChecks(report) {
  const priority={critical:0,high:1,medium:2};
  const rank=c=>c.passed?(c.change==='resolved'?3:4):priority[c.severity];
  const missing=report.unverified.map(id=>({id,code:'PRIOR_CHECK_UNVERIFIED',
    severity:'high',part:'event',position:Number(id.split('.').at(-1)),label:'Prior check not repeated',
    change:'unverified',passed:false,observation:'Not repeated',previous:null,
    remediation:'Restore the original case conditions and repeat the check.'}));
  return [...report.checks,...missing].sort((a,b)=>rank(a)-rank(b));
}
export function badge(row) {
  return row.passed?`<span class="tag pass">${word(row.change==='resolved'?'resolved':'clear')}</span>`:
    `<span class="tag ${row.severity}">${word(row.severity)}</span>`;
}
const count=(n,label)=>`<span>${label} <b>${n}</b></span>`;
export function checkList(entry,rows,selected,filter) {
  const {summary:s}=entry.report;
  const total=entry.report.checks.length+s.unverified;
  const filters=[['issues',t('Findings','Проблемы'),s.failed+s.unverified],
    ['fixed',t('Fixed','Исправлено'),s.resolved],['all',t('All checks','Все проверки'),total]];
  const options=filters.map(([id,text,n])=>btn('filter',count(n,text),'','filter',
    `data-id="${id}" aria-pressed="${filter===id}"`)).join('');
  return `<section class="queue surface" aria-label="${t('Check list','Список проверок')}">
    <div class="filters">${options}</div>
    <div class="queue-body">${rows.length?rows.map(r=>`<button type="button" data-action="select" data-id="${esc(r.id)}" class="finding" aria-pressed="${selected?.id===r.id}">
      <span class="ficon ${r.passed?'pass':r.severity}">${icon(r.passed?'check':'warning')}</span>
      <span class="row-main"><strong>${esc(label(r))}</strong><small>${esc(scope(r))} · ${word(r.passed&&r.change!=='resolved'?'clear':r.change)}</small></span>
      ${badge(r)}${icon('arrow')}</button>`).join(''):
      `<div class="empty">${icon('check')}<p>${filter==='issues'?t('No open findings in this packet.','В этом пакете нет открытых проблем.'):t('No fixes in this comparison.','В этом сравнении нет исправлений.')}</p>${btn('filter',t('View all checks','Все проверки'),'','plain','data-id="all"')}</div>`}</div>
    <footer>${t('Showing','Показано')} ${rows.length} ${t('of','из')} ${total} <span>${t('Scope','Профиль')} · MCP ${entry.report.protocol}</span></footer>
    </section>`;
}
export function inspect(entry,row) {
  if (!row) return `<section class="detail surface empty">${icon('shield')}<h2>${t('Review complete','Проверка завершена')}</h2>
    <p>${t('View all controls to inspect the evidence behind each decision.','Откройте все проверки, чтобы изучить результаты по каждому пункту.')}</p>
    ${btn('filter',t('View controls','Открыть проверки'),'','plain','data-id="all"')}</section>`;
  const hint=entry.triage[row.id]??{team:'none',step:'open'};
  const before=entry.report.compared?row.previous??'—':t('No baseline','Без сравнения');
  return `<section id="detail" class="detail surface" aria-label="${t('Selected check','Выбранная проверка')}">
    <div class="detail-head"><div class="inline">${badge(row)}<span class="sub">${scope(row)}</span></div>
      ${row.passed?'':btn('copy',t('Copy task','Копировать'),'copy','plain compact')}
    </div>
    <h2 tabindex="-1" id="detail-title">${esc(label(row))}</h2><code class="rule">${esc(row.id)}</code>
    <div class="comparison">
      <div><small>${t('Baseline','Базовая версия')}</small><strong>${esc(observation(before))}</strong></div>
      ${icon('arrow')}
      <div class="${row.passed?'good':'bad'}"><small>${t('Current','Сейчас')}</small><strong>${esc(observation(row.observation))}</strong></div>
    </div>
    <h3>${row.passed?t('Control guidance','Рекомендация'):t('How to fix','Как исправить')}</h3>
    <p>${esc(remedy(row))}</p>
    ${row.passed||row.change==='unverified'?'':`<div class="assignment">
      <label>${t('Team','Команда')}${choice(TEAMS,hint.team,'team',word)}</label>
      <label>${t('Follow-up','Статус работы')}${choice(STEPS,hint.step,'step',word)}</label></div>`}
    <details><summary>${t('Reproduce in CI','Повторить в CI')}</summary>
      <code class="command">mcp-agent-security start --review current.json${entry.baseline?' --baseline baseline.json':''} --text</code>
      <div class="inline">${btn('packet',t('Current JSON','Текущий JSON'),'export','plain compact')}${entry.baseline?btn('baseline',t('Baseline JSON','База JSON'),'export','plain compact'):''}</div></details>
    </section>`;
}

export function reviewHeader(entry) {
  const {report:r}=entry;
  const s=r.summary,total=r.checks.length+s.unverified;
  const failed=s.failed+s.unverified;
  const marks=orderedChecks(r).map(row=>`<i class="${row.passed?(row.change==='resolved'?'resolved':'pass'):row.severity}" title="${esc(label(row))}"></i>`).join('');
  return `<section class="summary surface">
    <div class="decision ${failed?'stop':'go'}">${icon(failed?'warning':'check')}
      <div><h2>${failed?t('Changes needed','Нужны исправления'):t('Checks passed','Проверки пройдены')}</h2>
      <span>${t('Offline review','Офлайн-проверка')} · ${t('exit','код')} ${r.exitCode}</span></div></div>
    <div class="scale"><div class="scale-label"><strong>${s.passed} ${t('of','из')} ${total} ${t('passed','пройдено')}</strong>
      <span>${t('Open','Открыто')} ${failed}</span></div><div class="strip" aria-hidden="true">${marks}</div></div>
    <div class="delta">${r.compared?
      `<span><strong>${s.added}</strong>${t('New','Новые')}</span><span><strong>${s.retained}</strong>${t('Recurring','Повторные')}</span><span><strong>${s.resolved}</strong>${t('Fixed','Исправлено')}</span>`:
      btn('compare',t('Add baseline','Добавить базу'),'plus','plain')}</div></section>
    ${s.unverified?`<p class="feedback">${t('Checks lacking comparable evidence','Недостаточно данных для сравнения')} · ${s.unverified}</p>`:''}`;
}
export function portfolio(entries) {
  const s=portfolioSummary(entries);
  return `<section class="surface portfolio"><div class="rollup">
    ${count(s.projects,t('Projects','Проекты'))}${count(s.blocked,t('Need work','Нужны изменения'))}
    ${count(s.critical,t('Critical','Критичные'))}${count(s.assigned,t('Assigned','Назначены'))}
    ${count(s.unverified,t('Unverified','Нет данных'))}</div>
    <div class="project-grid legend"><span>${t('Project','Проект')}</span><span>${t('Open','Открыто')}</span>
    <span>${t('New','Новые')}</span><span>${t('Fixed','Исправлено')}</span><span>${t('Decision','Итог')}</span></div>
    ${entries.map((entry,i)=>{
      const r=entry.report,c=r.summary;
      return `<button type="button" class="project-grid" data-action="pick" data-id="${i}"><strong>${esc(entry.current.subject)}</strong>
        <span>${c.failed+c.unverified}</span><span>${r.compared?c.added:'—'}</span><span>${r.compared?c.resolved:'—'}</span>
        <span class="tag ${r.exitCode?'critical':'pass'}">${r.status}</span>${icon('arrow')}</button>`;
    }).join('')}
    <footer>${t('Select a project to see its checks.','Выберите проект для просмотра проверок.')} ${t('A dash means no baseline.','Прочерк означает отсутствие базы.')}</footer></section>`;
}

export function printReport(entries,brand,includeAlias) {
  return entries.map((entry,i)=>{
    const {report:r,triage}=entry;
    const issues=orderedChecks(r).filter(row=>!row.passed || row.change==='resolved');
    return `<section class="sheet"><header><b>${esc(brand||'MCP Review Desk')}</b>
      <span>${t('Review','Проверка')} ${i+1} / ${entries.length}</span></header>
      <h1>${includeAlias?esc(entry.current.subject):t('Project','Проект')+' '+(i+1)} · ${r.status}</h1>
      <p>${evidenceLabel(entry)} · MCP ${r.protocol} · ${t('Offline only','Только офлайн')}</p>
      <div class="rollup">${count(r.summary.passed,t('Passed','Пройдено'))}
        ${count(r.summary.failed,t('Failed','Ошибки'))}${count(r.summary.unverified,t('Unverified','Нет данных'))}
        ${r.compared?count(r.summary.resolved,t('Fixed','Исправлено')):t('No baseline','Без сравнения')}</div>
      ${issues.map(row=>`<article>
        <h3>${badge(row)} ${esc(label(row))} · ${esc(scope(row))}</h3>
        <code>${esc(row.id)}</code><p>${esc(observation(row.observation))} · ${word(row.change)}
        ${triage[row.id]?' · '+word(triage[row.id].team)+' / '+word(triage[row.id].step):''}</p>
        ${row.passed?'':`<p>${esc(remedy(row))}</p>`}</article>`).join('')}
      <p>${t('This review covers only the supplied control data. No external server was contacted. It provides no security certification or approval to release.',
      'Проверены только данные из пакета. Внешние серверы не опрашивались. Отчёт не подтверждает сертификацию и не разрешает выпуск.')}</p>
      <small>MCP Review Desk · mcp-release-review-v1</small></section>`;
  }).join('');
}
