import {REVIEW_LIMIT,reviewSarif} from '../src/mcp-era-contract.mjs';
import {MAX_PROJECTS,MAX_WORKSPACE,makeEntry,demoEntry,openWorkspace,saveWorkspace,updateEntry,
  validatePortfolio,teamReport,csvReport,taskText,engagementScope} from './model.mjs';
import {esc,t,icon,btn,choice,word,label,remedy,evidenceLabel,orderedChecks,reviewHeader,
  checkList,inspect,portfolio,printReport} from './view.mjs';
import {collectPacket,evidenceEditor,eventEditor,attachDiscovery} from './editor.mjs';

const $=s=>document.querySelector(s);
const app=$('#app'),dialog=$('#dialog'),notice=$('#notice');
const data={example:[demoEntry()],export:[]};
let mode='example',page='review',index=0,filter='issues',selected=null;
let cleaned=false,brand='',includeAlias=false,dirty=false,modal='',opener=null,timer;
document.documentElement.lang=navigator.language.toLowerCase().startsWith('ru')?'ru':'en';
const entries=()=>data[mode], entry=()=>entries()[index];
const shown=()=>page==='portfolio'?entries():[entry()];
const format=o=>JSON.stringify(o,null,2)+'\n';
const notify=msg=>{
  clearTimeout(timer);
  notice.textContent=msg;
  timer=setTimeout(()=>{notice.textContent='';},4400);
};
const title=row=>row.current.subject==='ledger-demo'&&row.current.source==='example'?
  t('Ledger demo','Демо · Ledger'):row.current.subject;

function render(focus='',preserve=false) {
  const pos=$('.queue-body')?.scrollTop??0;
  const e=entry(),r=e.report;
  const rows=orderedChecks(r).filter(c=>filter==='all'||(filter==='fixed'?c.change==='resolved':!c.passed));
  const row=rows.find(c=>c.id===selected)??rows[0];
  selected=row?.id??null;
  const demo=mode==='example',single=page==='review';
  const reviewName=t('Review','Проверка');
  app.innerHTML=`<header class="mast"><div class="wrap mast-inner">
    <div class="brand">${icon('shield')}MCP Review Desk</div>
    <nav>${btn('review',reviewName,'board','nav',`aria-pressed="${single}"`)}
      ${btn('portfolio',t('Portfolio','Проекты'),'stack','nav',`aria-pressed="${!single}"`)}</nav>
    <div class="navbar-end"><span class="offline">${t('Offline','Офлайн')}</span>
      ${btn('language',t('RU','EN'),'','nav language','aria-label="'+t('Switch to Russian','Переключить на английский')+'"')}
      ${btn('guide',t('Guide','Справка'),'book','nav')}</div>
    </div></header>
    <main class="wrap">
      <div class="titlebar">
        <div><div class="context"><span>${evidenceLabel(e)}</span>${dirty&&mode==='export'?' · '+t('Unsaved','Не сохранено'):''}
        ${demo&&data.export.length?btn('return',t('Return to my work','К моим проектам'),'back','plain compact'):''}
        </div><h1 class="ts-title">${single?esc(title(e)):t('Portfolio','Проекты')}</h1></div>
        <div class="actions">${btn('open',t('Open files','Открыть'),'folder','secondary')}
        ${btn('create',t('New review','Новая проверка'),'plus','secondary')}
        ${btn('export',t('Export','Экспорт'),'export','primary ts-button')}</div>
      </div>
      ${single?`<div class="tools"><div class="inline">
        ${demo?`<div class="toggle">${btn('candidate',t('Candidate','До исправлений'),'','',`aria-pressed="${!cleaned}"`)}
          ${btn('clean',t('After fixes','После'),'','',`aria-pressed="${cleaned}"`)}</div>`:
          choice(entries().map((_,i)=>i),index,t('Project','Проект'),i=>title(entries()[i]))}
        <span class="muted hint">${r.compared?t('Compared with baseline','Сравнение с базой'):t('Current evidence only','Без базовой версии')}</span></div>
        <div class="inline">${btn('edit',t('Edit evidence','Изменить данные'),'pen','plain')}
        ${btn('compare',t('Compare','Сравнить'),'stack','plain')}</div></div>
        ${reviewHeader(e)}
        <div class="worktop">${checkList(e,rows,row,filter)}${inspect(e,row)}</div>`:portfolio(entries())}
      <footer class="foot">
        <span>${t('Local files only. Save your workspace before closing.','Данные хранятся в памяти. Сохраните работу перед закрытием.')}</span>
        <div class="inline">${btn('save',t('Save workspace','Сохранить работу'),'save','plain compact')}
        ${!demo?btn('demo',t('Example','Демо'),'','plain compact'):''}</div>
      </footer>
    </main>`;
  if (preserve&&$('.queue-body')) $('.queue-body').scrollTop=pos;
  if (focus) $(focus)?.focus({preventScroll:true});
  if (!single) return;
  if (row) {
    for (const select of app.querySelectorAll('.assignment select')) {
      select.addEventListener('change',()=>{
        const hint=e.triage[row.id]??{team:'none',step:'open'};
        hint[select.name]=select.value;
        e.triage[row.id]=hint;
        if(!demo) dirty=true;
        render('.assignment [name="'+select.name+'"]',true);
        notify(t('Follow-up updated. The check result stays unchanged.','Статус работы сохранён в памяти. Итог проверки не изменён.'));
      });
    }
  }
  $('.tools select')?.addEventListener('change',ev=>choose(Number(ev.target.value)));
}
function choose(n=0) {
  index=n; page='review'; selected=null;
  const r=entry().report;
  filter=r.exitCode?'issues':r.summary.resolved?'fixed':'all';
  render();
}
function show(id,name,content) {
  if (!dialog.open) opener=document.activeElement;
  modal=id;
  dialog.className=id==='edit'||id==='create'?'wide':'';
  dialog.innerHTML=`<div class="modal-head"><h2 id="modal-title">${name}</h2>
    ${btn('cancel','','close','plain square','aria-label="'+t('Close','Закрыть')+'"')}</div>
    <div class="modal-body">${content}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop=0;
}
function close() {
  if (dialog.open) dialog.close();
  modal='';
  opener?.focus?.({preventScroll:true});
}
function actionRow(action,name,hint,mark) {
  return `<button type="button" class="option" data-action="${action}">${icon(mark)}
    <span><strong>${name}</strong><small>${hint}</small></span>${icon('arrow')}</button>`;
}
function upload(id,name,info,multiple=false) {
  show(id,name,`<p>${info}</p><label class="picker">${icon('folder')}${t('Select JSON','Выбрать JSON')}
    <input type="file" id="file" accept=".json,application/json" ${multiple?'multiple':''}></label>
    <p id="file-error" class="feedback" role="alert"></p>
    <div class="dialog-actions">${btn('cancel',t('Cancel','Отмена'),'','plain')}
      ${btn('read',t('Load and check','Загрузить и проверить'),'','primary')}</div>`);
}
function download(name,body,type='application/json') {
  const link=document.createElement('a');
  const url=URL.createObjectURL(new Blob([body],{type:type+';charset=utf-8'}));
  link.href=url;
  link.download=name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),20000);
}
function addEntries(arr,replace=false) {
  const source=arr[0].current.source;
  const list=replace?arr:[...data[source],...arr];
  validatePortfolio(list);
  saveWorkspace(list); // enforce the complete round-trip budget up front
  data[source]=list;
  mode=source;
  dirty=source==='export';
  close();
  choose(replace?0:list.length-arr.length);
  if (arr.length>1) { page='portfolio';render(); }
}
async function readFiles() {
  const input=$('#file'),submit=dialog.querySelector('[data-action="read"]');
  const files=Array.from(input.files);
  const action=modal;
  const size=action==='workspace'?MAX_WORKSPACE:REVIEW_LIMIT;
  try {
    if (!files.length || files.length>(action==='open'?MAX_PROJECTS:1) ||
      files.some(f=>!f.size||f.size>size)) throw Error('SIZE');
    submit.disabled=true;
    input.disabled=true;
    const texts=await Promise.all(files.map(async f=>{
      const bytes=await f.arrayBuffer();
      if(bytes.byteLength!==f.size)throw Error('SIZE');
      return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    }));
    if (!dialog.open || input!==$('#file') || action!==modal) return;
    if (action==='workspace') {
      const loaded=openWorkspace(texts[0]);
      const shared=loaded[0].current.source;
      if (data[shared].length && !window.confirm(t('Replace this workspace with the saved file? Save any changes first.',
        'Заменить текущие проекты сохранённым файлом? Сначала сохраните изменения.'))) return;
      addEntries(loaded,true);dirty=false;render();
    } else if (action==='open') {
      const loaded=texts.map(text=>makeEntry(text));
      if (loaded.some(e=>e.current.source==='example')) {
        if (loaded.length!==1) throw Error('MIXED');
        cleaned=false;
        addEntries(loaded,true);
      } else addEntries(loaded);
    } else {
      const old=entry();
      const next=action==='next'?updateEntry(old,texts[0],format(old.current)):
        updateEntry(old,format(old.current),texts[0]);
      entries()[index]=next;
      if(mode==='export')dirty=true;
      close();choose(index);
    }
  } catch (error) {
    if (!input.isConnected) return;
    $('#file-error').textContent=error.message==='INCOMPATIBLE_REVIEW_BASELINE'?
      t('Project, source and policy must match.','Проект, источник и политика должны совпадать.'):
      action==='workspace'?t('Select one valid saved workspace, up to 512 KiB.','Выберите файл работы объёмом до 512 КиБ.'):
      t('Use UTF-8 review v1 packets, up to 32 KiB each. Use unique aliases, or choose Compare to update a project.',
        'Нужны пакеты review v1 в UTF-8 до 32 КиБ каждый. Используйте разные имена. Для обновления выберите «Сравнить».');
  } finally { submit.disabled=false;input.disabled=false; }
}

function guide() {
  show('guide',t('Using Review Desk','Как пользоваться'),
    `<ol class="guide"><li>${t('Explore the candidate, then select After fixes to see the same evidence rechecked.',
      'Изучите пример до исправлений, затем выберите «После», чтобы увидеть повторную проверку.')}</li>
    <li>${t('Choose New review for a redacted policy and observed facts, or load up to 12 separate review v1 JSON files. Use project aliases only.',
      'Создайте проверку на основе политики и обезличенных наблюдений или загрузите до 12 файлов review v1. Используйте псевдонимы проектов.')}</li>
    <li>${t('Use Compare to select a prior run. A policy change requires a new baseline. Missing tests and prior failures block a pass.',
      'Нажмите «Сравнить» и выберите прошлый запуск. При изменении политики нужна новая база. Пропущенные проверки блокируют успешный итог.')}</li>
    <li>${t('Assign issues, export a client report and save the workspace locally. Only a new evaluation can change a result.',
      'Назначьте ответственных, выгрузите отчёт для клиента и сохраните работу. Итог меняется только при повторной проверке.')}</li></ol>
    <p>${t('No external servers, automated certification, storage or telemetry. Keep saved workspaces private.',
      'Нет внешних запросов, автоматической сертификации и телеметрии. Храните сохранённые проекты приватно.')}</p>
    <code class="command">mcp-agent-security start --help</code>
    ${btn('license',t('Font license','Лицензия шрифта'),'','plain') }`);
}

function exportsDialog() {
  const batch=page==='portfolio';
  show('export',batch?t('Export portfolio','Экспорт проектов'):t('Export review','Экспорт проверки'),
    actionRow('print',t('Client report','Отчёт для клиента'),t('Print or save a PDF with your company name','Печать или PDF с названием компании'),'print')+
    actionRow('json',t('Report JSON','Отчёт JSON'),t('Results and evidence type, without aliases','Итоги и тип данных без псевдонимов'),'export')+
    actionRow('csv',t('Action list CSV','Список проверок CSV'),t('Controls, team and follow-up for spreadsheets','Проверки, ответственные и статусы для таблицы'),'board')+
    (batch?'':actionRow('sarif','SARIF 2.1.0',t('Open issues for compatible analysis tools','Замечания для совместимых инструментов'),'export')+
    actionRow('packet',t('Current evidence JSON','Пакет текущих данных JSON'),t('Contains your alias, policy and observations','Содержит псевдоним, политику и наблюдения'),'save'))+
    actionRow('save',t('Save full workspace','Сохранить все проекты'),t('Private JSON with evidence, baselines and assignments','Приватный JSON с данными, базой и назначениями'),'save')+
    actionRow('scope',t('Plan team support','Запросить сопровождение'),t('Create a minimal request for a service estimate','Подготовить обезличенную заявку на расчёт стоимости'),'stack'));
}
function scopeDialog() {
  const one=shown().length===1;
  show('scope',t('Team support request','Заявка на сопровождение'),`<p>${t(
    'Share project counts and the desired service with a provider. The file excludes names, policy, evidence content and findings. Review it before sharing through your agreed contact channel.',
    'Файл содержит количество проектов и выбранную услугу. Имена, политика, наблюдения и результаты исключены. Проверьте файл и передайте его через согласованный канал связи.')}</p>
    <p>${evidenceLabel(entry())} · ${t('Projects','Проектов')} ${shown().length}</p>
    ${one?actionRow('pilot',t('One-project pilot','Пилот для одного проекта'),
      t('Setup, prioritized report and one retest','Настройка, отчёт с приоритетами и повторная проверка'),'export'):''}
    ${actionRow('managed',t('Ongoing support','Регулярное сопровождение'),
      t('Baseline upkeep, monthly review and team handoff','Поддержка базовой версии, ежемесячный разбор и передача результатов'),'export')}
    <small>${t('Downloads scope.json only. No order or payment is submitted.',
      'Скачается только scope.json. Заказ и оплата не оформляются.')}</small>`);
}
function printOptions() {
  show('print',t('Prepare client report','Отчёт для клиента'),`<form id="print-form">
    <label>${t('Company name (optional)','Название компании (необязательно)')}
    <input name="brand" maxlength="60" autocomplete="off" placeholder="MCP Review Desk" value="${esc(brand)}"></label>
    <label class="flag"><input type="checkbox" name="alias" ${includeAlias?'checked':''}>${t('Include project aliases','Показывать псевдонимы проектов')}</label>
    <p>${t('For a private PDF turn off browser headers and footers in Print. The browser can otherwise add a local file path.',
    'Для приватного PDF отключите колонтитулы в окне печати. Браузер может добавить путь к локальному файлу.')}</p>
    <div class="dialog-actions">${btn('cancel',t('Cancel','Отмена'),'','plain')}
      <button class="ts-button primary" type="submit">${icon('print')}${t('Print / PDF','Печать / PDF')}</button></div></form>`);
}
function preparePrint() {
  $('#paper').innerHTML=printReport(shown(),brand,includeAlias);
}
window.addEventListener('beforeprint',preparePrint);
window.addEventListener('afterprint',()=>$('#paper').replaceChildren());

function switchDemo(isClean) {
  const sample=demoEntry(isClean);
  data.example=[sample];
  mode='example';cleaned=isClean;
  choose();
}
function compareDialog() {
  show('compare',t('Compare evidence','Сравнение версий'),
    actionRow('prior',t('Choose previous version','Загрузить предыдущую версию'),
      t('Replace the baseline. The current evidence stays in place.','Заменить базу. Текущие данные сохранятся.'),'folder')+
    actionRow('next',t('Review new version','Проверить новую версию'),
      t('Make current evidence the baseline and compare a new packet.','Сделать текущие данные базой и сравнить с новым пакетом.'),'clean')+
    (entry().baseline?actionRow('baseline',t('Save baseline JSON','Скачать базу JSON'),
      t('For offline comparison in CI','Для офлайн-сравнения в CI'),'export'):''));
}
async function handle(button) {
  const {action,id}=button.dataset;
  const e=entry();
  switch(action) {
    case 'review': page='review';render('[data-action="review"]');break;
    case 'portfolio': page='portfolio';render('[data-action="portfolio"]');break;
    case 'language':
      document.documentElement.lang=t('ru','en');
      render('[data-action="language"]',true);break;
    case 'guide': guide();break;
    case 'license': show('license','Public Sans',`<pre>${esc($('#license pre').textContent)}</pre>`);break;
    case 'cancel': close();break;
    case 'pick': choose(Number(id));break;
    case 'demo': mode='example';choose();break;
    case 'return': mode='export';choose();break;
    case 'candidate': case 'clean':
      if (cleaned!==(action==='clean')) switchDemo(action==='clean');
      break;
    case 'filter':
      filter=id;selected=null;render('.filter[aria-pressed=true]');break;
    case 'select':
      selected=id;
      render('.finding[aria-pressed=true]',true);
      if (matchMedia('(max-width: 760px)').matches) {
        $('#detail-title')?.focus({preventScroll:true});
        $('#detail')?.scrollIntoView({block:'start'});
      }
      break;
    case 'save':
      download('workspace.json',saveWorkspace(entries()));
      if(mode==='export')dirty=false;
      close();render('',true);notify(t('Save requested. Keep this file private.','Сохранение запрошено. Храните файл приватно.'));break;
    case 'open':
      show('choose',t('Open local files','Открыть локальные файлы'),
        actionRow('load',t('Review packets','Пакеты проверок'),t('One JSON per project, up to 12','Один JSON на проект, до 12 проектов'),'folder')+
        actionRow('workspace',t('Saved workspace','Сохранённая работа'),t('Recompute all results and restore follow-up','Пересчитать результаты и восстановить назначения'),'save'));
      break;
    case 'load': upload('open',t('Open packets','Открыть пакеты'),
      t('Use redacted review v1 JSON. No raw configs or secrets. Files are checked together.','Укажите обезличенные JSON review v1. Исключите исходные конфигурации и секреты. Файлы проверяются вместе.'),true);break;
    case 'workspace': upload('workspace',t('Open workspace','Открыть работу'),t('Choose a workspace previously saved in this app.','Выберите файл, сохранённый в этом приложении.'));break;
    case 'read': await readFiles();break;
    case 'compare':compareDialog();break;
    case 'prior': case 'next':
      upload(action,action==='next'?t('New evidence','Новая версия'):t('Baseline','Базовая версия'),
        t('Choose a review packet with the same project alias, source and policy.',
          'Выберите пакет с тем же проектом, источником и политикой.'));break;
    case 'create': case 'edit':
      show(action,action==='edit'?t('Edit evidence','Изменить данные'):t('New review','Новая проверка'),
        evidenceEditor(action==='edit'?e.current:null));
      attachDiscovery($('#evidence'));break;
    case 'add-case': {
      const set=new Set([...document.querySelectorAll('.case [name="number"]')].map(i=>Number(i.value)));
      if (document.querySelectorAll('.case').length>=16) return;
      let next=1;
      while (set.has(next)) next++;
      $('#cases').insertAdjacentHTML('beforeend',eventEditor({},next));
      $('#cases .case:last-child input')?.focus();break;
    }
    case 'remove-case':
      if (document.querySelectorAll('.case').length>1) button.closest('.case').remove();
      else $('#form-error').textContent=t('Keep at least one action.','Нужно хотя бы одно действие.');
      break;
    case 'copy': {
      const row=orderedChecks(e.report).find(c=>c.id===selected);
      const text=t(taskText(row),[label(row)+' · '+row.id,word(row.severity),row.observation,
        remedy(row),'Повторите офлайн-проверку с теми же номерами сценариев и политикой.'].join('\n'));
      try { await navigator.clipboard.writeText(text);notify(t('Task copied','Задача скопирована')); }
      catch { show('copy',t('Copy task','Копировать задачу'),`<textarea readonly>${esc(text)}</textarea>`);dialog.querySelector('textarea').select(); }
      break;
    }
    case 'export': exportsDialog();break;
    case 'scope': scopeDialog();break;
    case 'pilot': case 'managed':
      download('scope.json',format(engagementScope(shown(),action)));close();break;
    case 'print': printOptions();break;
    case 'json': download('review.json',format(page==='review'?e.report:teamReport(entries())));close();break;
    case 'sarif': download('review.sarif',format(reviewSarif(e.report)));close();break;
    case 'csv': download('controls.csv',csvReport(shown()),'text/csv');close();break;
    case 'packet': download('current.json',format(e.current));close();break;
    case 'baseline': download('baseline.json',format(e.baseline));close();break;
  }
}
document.addEventListener('click',ev=>{
  const button=ev.target.closest('button[data-action]');
  if (button) handle(button).catch(()=>notify(t('Action could not be completed.','Не удалось выполнить действие.')));
});
dialog.addEventListener('submit',ev=>{
  ev.preventDefault();
  const form=ev.target;
  if (form.id==='print-form') {
    brand=form.elements.brand.value.trim().replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'');
    includeAlias=form.elements.alias.checked;
    close(); preparePrint(); window.print();return;
  }
  if (form.id!=='evidence') return;
  try {
    const text=collectPacket(form,modal==='edit'?mode:'export');
    if (modal==='create') addEntries([makeEntry(text)]);
    else {
      const e=entry();
      entries()[index]=updateEntry(e,text,e.baseline?format(e.baseline):null);
      if(mode==='export')dirty=true;
      close();choose(index);
    }
  } catch (error) {
    $('#form-error').textContent=error.message==='INCOMPATIBLE_REVIEW_BASELINE'?
      t('A comparison requires the same policy. Start a new review to change it.',
        'Для сравнения нужна та же политика. Чтобы изменить её, начните новую проверку.'):
      t('Check the alias, case numbers and version. Required capabilities must be allowed. Use up to 12 unique projects.',
        'Проверьте псевдоним, номера и версию. Обязательные функции должны быть разрешены. До 12 разных проектов.');
  }
});
dialog.addEventListener('cancel',()=>{modal='';});
window.addEventListener('beforeunload',event=>{
  if (dirty) {event.preventDefault();event.returnValue=true;}
});
render();
