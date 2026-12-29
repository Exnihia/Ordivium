const $=s=>document.querySelector(s)
const main=$('main'),modal=$('dialog'),form=$('form')
const paths={
 每日任务:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 15l3 3 5-5',
 shuffle:'M3 6h3q2 0 4 3l4 6q2 3 4 3h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3',
 全部显示:'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
 总览:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 物理:'M20 4C15-1-1 15 4 20S25 9 20 4ZM4 4C-1 9 15 25 20 20S9-1 4 4ZM11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
 业余学习:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
 娱乐:'M8 6h8q4 0 5 5l1 6q0 5-5 1l-2-2H9l-2 2q-5 4-5-1l1-6q1-5 5-5ZM6 11h4m-2-2v4m8-1h.1M18 10h.1',
 plus:'M12 5v14M5 12h14',close:'M6 6l12 12M6 18 18 6',
 sun:'M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
 moon:'M21 13A9 9 0 0 1 11 3 9 9 0 1 0 21 13Z',
 db:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 1 0 16 0V6M4 12a8 3 0 1 0 16 0',
 clock:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 7v5l3 2',
 calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h1m3 0h1m3 0h1m-9 3h1m3 0h1',
 chart:'M4 20V10m6 10V4m6 16v-7m5 7H2',
 left:'M15 6l-6 6 6 6',right:'M9 6l6 6-6 6',
 arrow:'M4 12h16m-6-6 6 6-6 6',sort:'M6 20V4L3 7m15-3v16l3-3M10 7h4m-4 5h4m-4 5h4',
 check:'M4 12l5 5L20 6',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'
}
const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const opt=(value,label,active)=>`<option value="${esc(value)}" ${active===value?'selected':''}>${esc(label)}</option>`
const btn=(action,label,cls='',title='')=>`<button type="button" data-act="${action}" class="${cls}" ${title?`title="${title}" aria-label="${title}"`:''}>${label}</button>`
const heading=(symbol,name)=>`<h2>${icon(symbol)}${name}</h2>`
const tabs=['总览','全部显示',...areas,'每日任务']
const orders={总览:'截止最近',全部显示:'截止最近'}
let database,state,page='总览',group='',filter='全部',month=today().slice(0,7)
let start=today(),end=start,busy=false,ready=false,timer
function notice(s){
  $('#notice').textContent=s
  clearTimeout(timer)
  timer=setTimeout(()=>$('#notice').textContent='',3500)
}
function theme(light){
  document.documentElement.classList.toggle('light',light)
  $('#theme').innerHTML=icon(light?'moon':'sun')
  $('#theme').title=light?'切换深色模式':'切换浅色模式'
}
try{theme(localStorage.theme==='light')}catch{theme(false)}
$('#theme').onclick=()=>{
  const light=!document.documentElement.classList.contains('light')
  theme(light)
  try{localStorage.theme=light?'light':'dark'}catch{notice('主题偏好保存失败')}
}
$('#files').innerHTML=icon('db')+'<span>数据管理</span>'
$('#files').title='数据管理'
const areaClass=a=>'a'+areas.indexOf(a)
const source=t=>state.groups.get(t.group)
const pending=t=>t.progress<100
const dueLabel=t=>t.due?t.due.replace('-','年').replace('-','月')+(t.due.length===7?'月':'日'):'无限期'
function urgency(t,day){
  const n=days(deadline(t.due),day)
  return n<0?'逾期 '+(-n)+' 天':n===0?'今天截止':n===1?'明天截止':'剩 '+n+' 天'
}
function taskRow(t){
  const g=source(t),done=!pending(t)
  return `<article class="${areaClass(g.area)}">
    ${btn('toggle:'+t.id,done?icon('check'):'','tick '+(done?'checked':''),done?'重新打开':'完成任务')}
    <button class="row" data-act="edit:${t.id}">
      <span><b>${esc(t.name)}</b><small><em>${g.area}</em> · ${esc(g.name)}${t.parts.length?' · 小任务 '+t.parts.filter(p=>!pending(p)).length+'/'+t.parts.length:''}</small></span>
      <span class="meter"><progress value="${t.progress}" max="100"></progress>${t.progress}%</span>
      <span class="due">${dueLabel(t)}<small class="${!done&&t.due&&days(deadline(t.due),today())<=3?'hot':''}">${done?'已完成':t.due?t.kind+' · '+urgency(t,today()):'无截止日期'}</small></span>
      ${t.parts.length?`<span class="subtasks">${t.parts.map(p=>`
        <span class="subtask">
          <span class="${pending(p)?'':'done'}">${esc(p.name)}</span>
          <span class="meter">${pending(p)?'':icon('check')}${p.progress}%</span>
        </span>`).join('')}</span>`:''}
    </button></article>`
}
function empty(title,desc){
  return `<div class="empty"><img src="trail.svg" alt=""><b>${title}</b><small>${desc}</small></div>`
}
function sortControl(){
  const options=['截止最近','截止最晚','硬性优先','进度最低']
  if(page==='全部显示') options.push('进度最高','按板块','按名称','最新创建')
  return `<label class="sort">${icon('sort')}<select aria-label="排序" id="sort">${options.map(x=>opt(x,x,orders[page])).join('')}</select></label>`
}
function sortTasks(list){
  const order=orders[page]
  // 重放后的任务按创建事件顺序排列，筛选保留这个顺序。
  if(order==='最新创建') return list.reverse()
  return list.sort((a,b)=>{
    const byDate=a.due&&b.due ? deadline(a.due).localeCompare(deadline(b.due))*(order==='截止最晚'?-1:1)
      : Number(!!b.due)-Number(!!a.due)
    if(order==='进度最低') return a.progress-b.progress||byDate
    if(order==='进度最高') return b.progress-a.progress||byDate
    if(order==='硬性优先') return Number(b.kind==='硬性')-Number(a.kind==='硬性')||byDate
    if(order==='按板块') return areas.indexOf(source(a).area)-areas.indexOf(source(b).area)||byDate
    if(order==='按名称') return a.name.localeCompare(b.name,'zh-CN',{numeric:true})
    return byDate
  })
}
function recent(tasks){
  const list=sortTasks(tasks.filter(t=>pending(t)&&t.due))
  return `<section class="recent"><div class="line">${heading('clock','近期截止')}<i>${list.length}</i>
    ${sortControl()}</div>
    <div class="list">${list.map(taskRow).join('')||empty('暂无即将截止的任务','新建带有截止日期的任务后，会在这里显示')}</div>
    <footer>${areas.map(a=>`<span class="${areaClass(a)}"><u></u>${a}</span>`).join('')}</footer></section>`
}
const week='一二三四五六日'
function calendar(tasks){
  const first=dateOf(month+'-01'),offset=(first.getDay()+6)%7
  const count=Math.ceil((offset+Number(deadline(month).slice(-2)))/7)*7
  let cells=''
  for(let j=0;j<count;j++){
    const d=new Date(first)
    d.setDate(1+j-offset)
    const day=localDay(d),items=tasks.filter(t=>t.due&&deadline(t.due)===day)
    const labels=items.map(t=>source(t).area+' · '+t.name+(t.due.length===7?'（月底）':''))
    cells+=btn('date:'+day,`<b>${d.getDate()}</b>`+items.slice(0,2).map((t,k)=>
      `<span class="${areaClass(source(t).area)} ${pending(t)?'':'done'}">${t.due.length===7?'月底 · ':''}${esc(t.name)}</span>`).join('')+
      (items.length>2?'<small>+'+(items.length-2)+'</small>':''),
      'day '+(day===today()?'today':day.startsWith(month)?'':'muted'),esc([day,...labels].join(' / ')))
  }
  return `<section class="calendar"><div class="line">${heading('calendar','截止日历')}
    <div class="months">${btn('now','今天','outline')}${btn('prev',icon('left'),'','上个月')}
    <b>${first.getFullYear()}年${first.getMonth()+1}月</b>${btn('next',icon('right'),'','下个月')}</div></div>
    <div class="grid">${[...week].map(w=>'<small>'+w+'</small>').join('')}${cells}</div></section>`
}
function history(){
  const snapshot=end===today()?state:replay(database,end)
  const logs=snapshot.changes.filter(x=>x.day>=start).reverse().sort((a,b)=>b.day.localeCompare(a.day))
  const urgent=[...snapshot.tasks.values()].filter(t=>pending(t)&&t.due&&days(deadline(t.due),end)<=7)
    .sort((a,b)=>deadline(a.due).localeCompare(deadline(b.due)))
  const entry=(t,label)=>`<div class="entry ${areaClass(source(t).area)}"><em>${source(t).area} · ${esc(source(t).name)}</em><b>${esc(t.name)}</b><span>${esc(label)}</span></div>`
  return `<section class="history"><div class="line">${heading('chart','每日进度')}
    <div class="range">${btn('today','今天',start===today()&&end===start?'active':'')}${btn('week','近 7 天',days(end,start)===6&&end===today()?'active':'')}${btn('range',icon('calendar')+'自定义', 'custom')}</div></div>
    <div class="columns"><div><h3><u></u>工作记录 <small>${start===end?end:start+' 至 '+end}</small></h3>
    <div class="feed">${logs.map((x,k)=>(start!==end&&logs[k-1]?.day!==x.day?'<h4>'+x.day+'</h4>':'')+entry(x.task,x.label)).join('')||'<small>这段时间还没有任务动态</small>'}</div></div>
    <div><h3><u></u>截止提醒 <small>${end===today()?'今天':end}起 7 天内及逾期</small></h3>
    <div class="feed">${urgent.map(t=>entry(t,t.kind+' · '+urgency(t,end))).join('')||'<small>暂无临近截止的任务</small>'}</div></div></div></section>`
}
function board(tasks){
  const all=page==='全部显示'
  const groups=[...state.groups.values()].filter(g=>all||g.area===page)
  const list=tasks.filter(t=>(all||(source(t).area===page&&(!group||t.group===group)))
    &&(filter==='全部'||pending(t)===(filter==='进行中')))
  if(all) sortTasks(list)
  const controls=all ? `<strong>任务</strong><i>${list.length}</i>${sortControl()}` : `
    ${btn('group:','全部子板块',group?'':'active')}
    ${groups.map(g=>btn('group:'+g.id,esc(g.name),group===g.id?'active':'')).join('')}
    ${btn('addGroup',icon('plus')+'子板块','outline')}`
  return `<section class="board ${areaClass(page)}"><div class="line">${controls}
    <select id="filter" aria-label="任务状态">${['全部','进行中','已完成'].map(x=>opt(x,x,filter)).join('')}</select></div>
    ${list.map(taskRow).join('')||empty('暂无任务',groups.length?'可以新建任务或切换筛选条件':'点击「新建任务」即可同时创建子板块')}</section>`
}
let dailyDate=''
const reasonDrafts=new Map()
function quickReason(t){
  const draft=reasonDrafts.get(t.id)??t.reason
  return `<div class="quick-reason">
    <textarea rows="1" maxlength="500" data-reason="${t.id}" aria-label="${esc(t.name)}的未完成原因"
      placeholder="未完成原因（选填）">${esc(draft)}</textarea>
    <button type="button" class="outline" data-act="saveReason:${t.id}" ${draft===t.reason?'disabled':''}>保存</button>
  </div>`
}
main.addEventListener('input',e=>{
  const field=e.target,id=field.dataset.reason
  if(!id) return
  const changed=field.value!==dailyOn(database.daily.get(id),lastDay).reason
  if(changed) reasonDrafts.set(id,field.value)
  else reasonDrafts.delete(id)
  field.nextElementSibling.disabled=!changed
})
main.addEventListener('keydown',e=>{
  if(!e.target.dataset.reason||e.isComposing||e.key!=='Enter'||e.shiftKey) return
  e.preventDefault()
  e.target.nextElementSibling.click()
})
function dailyChecklist(t,past){
  if(!t.items.length) return ''
  const rows=t.items.map((item,i)=>`
    <button type="button" role="checkbox" aria-checked="${item.done}" ${past?'disabled':`data-act="dailyItem:${t.id}:${i}"`}>
      <span class="tick ${item.done?'checked':''}">${item.done?icon('check'):''}</span>
      <span class="${item.done?'done':''}">${esc(item.name)}</span>
    </button>`).join('')
  return `<div class="daily-items" role="group" aria-label="${esc(t.name)}详情">${rows}</div>`
}
function dailyStatus(t){
  const count=t.items.filter(item=>item.done).length
  const label=t.done?'已完成':count?'部分完成':'未完成'
  return t.items.length?label+' '+count+'/'+t.items.length:label
}
function dailyBoard(){
  const home=page==='总览',now=today(),day=home?now:dailyDate||now
  const past=day!==now,tasks=dailyList(database,day,now)
  const rows=tasks.map(t=>{
    const content=`<span><b class="${t.done?'done':''}">${esc(t.name)}</b>
      ${past&&t.reason?'<small>未完成原因 · '+esc(t.reason)+'</small>':''}</span>
      <em class="${!t.done&&t.items.some(item=>item.done)?'hot':''}">${dailyStatus(t)}</em>`
    const checklist=dailyChecklist(t,past)
    if(past) return `<article><div class="row">${content}</div>${checklist}</article>`
    return `<article>
      ${btn('dailyToggle:'+t.id,t.done?icon('check'):'','tick '+(t.done?'checked':''),t.done?'标为未完成':'标为完成')}
      ${btn('dailyEdit:'+t.id,content,'row')}
      ${t.done?'':quickReason(t)}${checklist}</article>`
  }).join('')
  const count=`<strong>已完成 ${tasks.filter(t=>t.done).length} / ${tasks.length}</strong>`
  if(home) return `<section class="board daily daily-home"><div class="line">
    ${heading('每日任务','每日任务')}${tasks.length?count:'<small>暂无每日任务</small>'}
    ${btn('dailyNew',icon('plus')+'新建每日任务','link')}
    ${btn('page:每日任务','查看历史'+icon('arrow'),'outline')}</div>
    ${rows?'<div class="daily-list">'+rows+'</div>':''}</section>`
  return `<section class="board daily"><div class="line">
    <label>查看日期 <input id="dailyDate" type="date" value="${day}" max="${now}"></label>
    ${past?btn('dailyToday','回到今天','outline'):''}
    ${count}
    <small>${past?'历史记录仅供查看':'每天零点重新开始，填写原因后按 Enter 或点击保存'}</small></div>
    ${rows||empty('暂无每日任务',past?'这一天没有每日任务':'新建一次，每天都会出现在这里')}</section>`
}
async function writeDaily(id,values){
  const next=changeDaily(database,id,values)
  await storageLayer.write(next,database,false)
  database=next
  reasonDrafts.delete(id)
}
async function saveReason(id,field){
  const values={...dailyOn(database.daily.get(id)),reason:field.value}
  await writeDaily(id,values)
  if(field.value!==values.reason){
    reasonDrafts.set(id,field.value)
    field.nextElementSibling.disabled=false
    return
  }
  field.value=values.reason.trim()
  field.nextElementSibling.disabled=true
  field.focus()
  notice('原因已保存')
}
async function saveDaily(id,values,itemAction){
  const draft=itemAction&&!values.done?reasonDrafts.get(id):undefined
  await writeDaily(id,values)
  if(draft!==undefined) reasonDrafts.set(id,draft)
  dailyDate=''
  modal.close()
  render()
  if(id) main.querySelector(`[data-act="${itemAction||'dailyToggle:'+id}"]`)?.focus()
  notice('已保存')
}
function dailyEditor(task){
  const day=today(),t=task?dailyOn(task,day):{name:'',done:false,reason:'',items:[]}
  if(reasonDrafts.has(t.id)) t.reason=reasonDrafts.get(t.id)
  dialog(task?'编辑每日任务':'新建每日任务',`
    <label>任务名称<input id="dailyName" maxlength="120" required value="${esc(t.name)}"></label>
    <label>详情（每行一件事，选填）<textarea id="dailyDetails" rows="4" placeholder="例如：颈部拉伸 5 分钟&#10;肩部放松 10 次">${esc(t.items.map(item=>item.name).join('\n'))}</textarea></label>
    <small>逐项勾选后显示部分完成，全部勾完自动完成。整项勾选或取消会同步所有事项。</small>
    <label>今日状态<select id="dailyStatus"><option value="no">未完成</option><option value="partial">部分完成</option><option value="yes">已完成</option></select></label>
    <label id="reasonField">未完成原因（选填）<textarea id="reason" rows="3" maxlength="500">${esc(t.reason)}</textarea></label>
    ${task?btn('dailyDelete:'+t.id,icon('trash')+'删除每日任务','danger'):''}`,()=>{
      check(day===today(),'已跨日，请复制需要保留的内容后关闭并重新打开编辑窗口')
      const items=editDetails(t.items,details.value)
      const done=status.value==='yes'
      if(status.value==='no') items.forEach(item=>item.done=false)
      return saveDaily(t.id,{name:$('#dailyName').value,items,done,reason:$('#reason').value})
    })
  const status=$('#dailyStatus'),details=$('#dailyDetails')
  status.onchange=()=>$('#reasonField').hidden=status.value==='yes'
  details.oninput=()=>{
    const items=editDetails(t.items,details.value)
    const count=items.filter(item=>item.done).length
    const partial=count>0&&count<items.length
    status.querySelector('[value=partial]').hidden=!partial
    status.value=partial?'partial':(items.length?count===items.length:t.done)?'yes':'no'
    status.onchange()
  }
  details.oninput()
}
function render(){
  $('nav').innerHTML=tabs.map(a=>btn('page:'+a,icon(a)+a,areaClass(a)+(page===a?' selected':''))).join('')
  const d=new Date(),tasks=[...state.tasks.values()]
  main.innerHTML=`<div class="mast"><h1>${page==='总览'?'任务总览':page}</h1>
    <span>${d.getMonth()+1}月${d.getDate()}日 · 星期${week[(d.getDay()+6)%7]}</span>
    ${page==='每日任务'?btn('dailyNew',icon('plus')+'新建每日任务','primary'):
      btn('draw',icon('shuffle')+'随机任务','link')+btn('new',icon('plus')+'新建任务','primary')}</div>`+
    (page==='每日任务'?dailyBoard():page==='总览'?dailyBoard()+'<div class="dashboard">'+recent(tasks)+calendar(tasks)+'</div>'+history():board(tasks))
  $('nav .selected').setAttribute('aria-current','page')
  if($('#dailyDate')) $('#dailyDate').onchange=e=>{
    const day=e.target.value
    if(!validDay(day)||day>today()){
      e.target.value=dailyDate||today()
      return notice('请选择今天或更早的日期')
    }
    dailyDate=day===today()?'':day
    render()
    $('#dailyDate').focus()
  }
  if($('#sort')) $('#sort').onchange=e=>{orders[page]=e.target.value;render();$('#sort').focus()}
  if($('#filter')) $('#filter').onchange=e=>{filter=e.target.value;render();$('#filter').focus()}
}
function dialog(title,html,submit,save='保存'){
  $('#body').innerHTML=`<div class="line"><h2>${title}</h2>${btn('close',icon('close'),'','关闭')}</div>`+html+
    (submit?`<div class="actions">${btn('close','取消')}<button class="primary">${save}</button></div>`:'')
  $('#error').textContent=''
  form.onsubmit=e=>{e.preventDefault();run(submit)}
  modal.showModal()
  modal.scrollTop=0
  modal.querySelector('input:not([type=hidden])')?.focus()
}
modal.oncancel=e=>{if(busy)e.preventDefault()}
async function run(fn){
  if(busy||!ready) return
  busy=true
  $('#error').textContent=''
  try{await fn()}catch(e){
    const msg='操作失败，'+e.message
    if(modal.open){
      $('#error').textContent=msg
      $('#error').scrollIntoView({block:'nearest'})
    }
    else notice(msg)
  }finally{busy=false}
}
async function persist(batch,replace=false){
  const next=replace?batch:prepare(database,state,batch),projection=replay(next)
  await storageLayer.write(next,database,replace)
  database=next
  state=projection
  modal.close()
  if(replace){page='总览';group='';start=end=today();reasonDrafts.clear()}
  render()
  notice(replace?'已导入，原数据已备份':'已保存')
}
const saveChange=(type,data)=>persist([{type,data}])
const groupInput='<label>新子板块名称<input id="groupName" maxlength="120" placeholder="输入子板块名称"></label>'
function newGroup(area){
  const name=$('#groupName').value.trim()
  check(named(name),'请填写子板块名称')
  return {id:uid(),area,name}
}
function control(p,id=''){
  return `<div class="control" data-id="${id}">
    <input type="checkbox" aria-label="标记完成" ${p.progress===100?'checked':''}>
    ${id?`<input type="text" aria-label="小任务名称" placeholder="小任务名称" required maxlength="120" value="${esc(p.name)}">`:''}
    <input type="range" aria-label="调节进度" value="${p.progress}">
    <input type="number" aria-label="进度百分比" required min="0" max="100" value="${p.progress}">%
    ${id?btn('remove',icon('close'),'','移除小任务'):''}</div>`
}
function addPart(after){
  const parts=$('#parts')
  const html=control({name:'',progress:0},uid())
  if(after) after.insertAdjacentHTML('afterend',html)
  else parts.insertAdjacentHTML('beforeend',html)
  const row=after?after.nextElementSibling:parts.lastElementChild
  row.querySelector('[type=text]').focus()
  average()
}
function setProgress(el,value){
  el.querySelector('[type=checkbox]').checked=value===100
  el.querySelector('[type=range]').value=value
  el.querySelector('[type=number]').value=value
}
const progress=el=>Number(el.querySelector('[type=number]').value)
const meanProgress=values=>Math.floor(values.reduce((sum,n)=>sum+n,0)/values.length)
function average(){
  const parts=[...document.querySelectorAll('#parts .control')]
  if(parts.length) setProgress($('#total .control'),meanProgress(parts.map(progress)))
}
form.oninput=e=>{
  const el=e.target.closest('.control')
  if(!el||e.target.type==='text'||!e.target.validity.valid) return
  const n=e.target.type==='checkbox'?(e.target.checked?100:0):Number(e.target.value)
  if(e.target.type==='number'){
    el.querySelector('[type=checkbox]').checked=n===100
    el.querySelector('[type=range]').value=n
  }else setProgress(el,n)
  if(el.dataset.id) average()
}
let pool={area:'',soft:true,open:true}
try{
  const saved=JSON.parse(localStorage.getItem('drawPool'))
  if(saved&&['','物理','娱乐'].includes(saved.area))
    pool={area:saved.area,soft:saved.soft!==false,open:saved.open!==false}
}catch{}
function randomDialog(){
  let task,part,drawCount
  dialog('随机任务',`
    <fieldset id="pool" class="line" aria-label="随机池">
      <select aria-label="随机范围">${opt('','全部板块',pool.area)+opt('物理','纯工作（物理）',pool.area)+opt('娱乐','纯娱乐',pool.area)}</select>
      <label><input type="checkbox" id="soft" ${pool.soft?'checked':''}>含软性</label>
      <label><input type="checkbox" id="openEnded" ${pool.open?'checked':''}>含无限期</label>
    </fieldset>
    <small id="poolInfo"></small>
    <div id="pick" aria-live="polite"></div>`,async()=>{
      if(!task) return
      const value=progress($('#pick .control'))
      const parts=task.parts.map(p=>p.id===part?.id?{...p,progress:value}:p)
      const total=part&&value!==part.progress?meanProgress(parts.map(p=>p.progress)):task.progress
      await saveChange('update',{...task,parts,progress:part?total:value})
    },'保存进度')
  $('.actions').insertAdjacentHTML('afterbegin','<button id="again" type="button" class="link">'+icon('shuffle')+'换一个</button>')
  const pick=$('#pick'),again=$('#again'),settings=$('#pool')
  function draw(previous){
    const result=drawTask(state,pool,previous)
    drawCount=result.count
    task=result.task
    part=task?.parts.find(pending)
    $('#poolInfo').textContent='随机池 · '+result.count+' 项未完成任务，越紧迫越容易抽中'
    again.disabled=result.count<2
    $('.actions .primary').disabled=!task
    if(!task){
      pick.textContent='没有符合条件的任务，请调整随机池或新建任务。'
      return
    }
    const g=source(task)
    pick.innerHTML=`<small class="${areaClass(g.area)}"><em>${g.area}</em> · ${esc(g.name)} · ${task.due?task.kind+' · '+urgency(task,today()):'无限期'}</small>
      <h2>${esc(task.name)}</h2>
      <div>${part?'小任务 · '+esc(part.name):'任务进度'}</div>
      ${control(part||task)}`
  }
  settings.onchange=()=>{
    pool={area:$('#pool select').value,soft:$('#soft').checked,open:$('#openEnded').checked}
    try{localStorage.setItem('drawPool',JSON.stringify(pool))}
    catch{$('#error').textContent='随机池设置仅本次生效，浏览器未能保存偏好。'}
    draw()
  }
  again.onclick=()=>draw(task.id)
  pick.oninput=({target})=>{
    const value=target.type==='checkbox'?(target.checked?100:0):Number(target.value)
    settings.disabled=!target.validity.valid||value!==(part||task).progress
    again.disabled=settings.disabled||drawCount<2
  }
  draw()
  $('#pick [type=range]')?.focus()
}
function editor(t,day){
  const area=t?source(t).area:areas.includes(page)?page:areas[0]
  const task=t||{id:uid(),name:'',people:'',work:'',progress:0,parts:[],kind:day?'硬性':'无限期',due:day||''}
  dialog(t?'编辑任务':'新建任务',`
    <div class="task-info">
    <h3>基本信息</h3>
    <label class="task-name">任务名称<input id="name" required maxlength="120" placeholder="准备做什么？" value="${esc(task.name)}"></label>
    <label>板块<select id="area" ${t?'disabled':''}>${areas.map(a=>opt(a,a,area)).join('')}</select></label>
    <label>子板块<select id="group" ${t?'disabled':''}></select></label>
    <div id="extra">${groupInput}</div>
    <label>截止类型<select id="kind">${['无限期','硬性','软性'].map(x=>opt(x,x,task.kind)).join('')}</select></label>
    <label id="precision">日期精度<select id="unit">${opt('date','具体日期','')+opt('month','只到月份',task.due.length===7?'month':'')}</select></label>
    <label id="deadline">截止时间<input id="due" required></label>
    <label class="task-people">合作者<input id="people" placeholder="选填" value="${esc(task.people)}"></label>
    <label class="task-work">具体工作<textarea id="work" rows="2" placeholder="记录工作内容或备注">${esc(task.work)}</textarea></label>
    </div>
    <div id="total"><h3>任务进度</h3>${control(task)}</div>
    <div class="line"><b>小任务</b>${btn('part',icon('plus')+'添加小任务','link')}</div>
    <div id="parts">${task.parts.map(p=>control(p,p.id)).join('')}</div>
    <small>调整小任务时按平均值更新总进度，也可手动设置总进度。</small>
    ${t?btn('delete:'+t.id,icon('trash')+'删除任务','danger'):''}`,async()=>{
      const batch=[]
      let gid=$('#group').value
      if(!gid){
        const g=newGroup($('#area').value)
        batch.push({type:'group',data:g})
        gid=g.id
      }
      const data={id:task.id,group:gid,name:$('#name').value.trim(),people:$('#people').value,work:$('#work').value,
        kind:$('#kind').value,due:$('#due').disabled?'':$('#due').value,progress:progress($('#total .control')),
        parts:[...document.querySelectorAll('#parts .control')].map(el=>({
          id:el.dataset.id,name:el.querySelector('[type=text]').value.trim(),progress:progress(el)
        }))}
      batch.push({type:t?'update':'create',data})
      await persist(batch)
      if(!t&&page!=='总览'){group=areas.includes(page)?gid:'';filter='全部';render()}
    },t?'保存修改':'创建任务')
  $('#parts').onkeydown=e=>{
    if(e.key!=='Enter'||!e.ctrlKey||e.shiftKey||e.altKey||e.metaKey||e.isComposing) return
    const row=e.target.closest('.control')
    if(!row) return
    e.preventDefault()
    if(!e.repeat) addPart(row)
  }
  const groups=()=>{
    $('#group').innerHTML=[...state.groups.values()].filter(g=>g.area===$('#area').value)
      .map(g=>opt(g.id,g.name,t?.group||group)).join('')+'<option value="">＋ 新建子板块</option>'
    $('#extra').hidden=!!$('#group').value
  }
  $('#area').onchange=groups
  $('#group').onchange=()=>$('#extra').hidden=!!$('#group').value
  groups()
  const due=$('#due')
  function updateDate(){
    $('#precision').hidden=$('#deadline').hidden=due.disabled=$('#kind').value==='无限期'
    const v=due.value||task.due
    due.type=$('#unit').value
    due.value=due.type==='month'?v.slice(0,7):deadline(v)
  }
  $('#unit').onchange=$('#kind').onchange=updateDate
  updateDate()
}
function range(){
  dialog('查看历史进度',`<div class="pair"><label>开始日期<input type="date" id="start" required max="${today()}" value="${start}"></label>
    <label>结束日期<input type="date" id="end" required max="${today()}" value="${end}"></label></div>
    <small>包含起止两天，截止提醒按结束日的进度和最新截止时间计算。</small>`,()=>{
    const a=$('#start').value,b=$('#end').value
    check(validDay(a)&&validDay(b)&&a<=b,'请检查起止日期')
    start=a;end=b;modal.close();render()
  },'查看')
}
$('#files').onclick=()=>run(()=>dialog('数据管理',`
  <p>数据仅保存在当前浏览器。导出包含每日任务历史和原因、子板块、普通任务资料和完整进度日志，含已删除任务，请妥善保管。</p>
  ${btn('export','导出 JSON 文件','primary')}
  <label>导入并替换当前数据<input id="file" type="file" accept=".json"></label>
  <p>导入前自动保留一份本地备份。再次导入或恢复时，备份会更新。</p>
  ${btn('restore','恢复上次导入前的数据','outline')}
  ${btn('migration','恢复升级前的数据','outline')}`))
async function replace(file){
  const list=unpack(file)
  if(confirm(`将用 ${list.daily.size} 条每日任务、${list.groups.size} 个子板块、${list.tasks.size} 条普通任务（含已删除）和 ${list.events.length} 条事件替换当前全部数据，确认继续？`)) await persist(list,true)
}
form.onchange=e=>{
  if(e.target.id==='file'&&e.target.files.length) run(async()=>{
    const file=e.target.files[0]
    e.target.value=''
    await replace(JSON.parse(await file.text()))
  })
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]')
  if(!el) return
  const [act,id,index]=el.dataset.act.split(':')
  run(async()=>{
    const t=state.tasks.get(id)
    switch(act){
      case 'close': return modal.close()
      case 'page': page=id;group='';filter='全部';dailyDate='';break
      case 'group': group=id;break
      case 'addGroup': return dialog('新建子板块 · '+page,groupInput,async()=>{
        const g=newGroup(page)
        await saveChange('group',g)
        group=g.id;render()
      })
      case 'new':return editor()
      case 'dailyNew':return dailyEditor()
      case 'dailyToday':dailyDate='';break
      case 'saveReason':{
        if(lastDay!==today()) return refreshDay()
        return saveReason(id,el.previousElementSibling)
      }
      case 'dailyEdit':
        if(lastDay!==today()) return refreshDay()
        return dailyEditor(database.daily.get(id))
      case 'dailyItem':{
        if(lastDay!==today()) return refreshDay()
        const task=dailyOn(database.daily.get(id))
        const item=task.items[index]
        item.done=!item.done
        task.done=task.items.every(i=>i.done)
        return saveDaily(id,task,el.dataset.act)
      }
      case 'dailyToggle':{
        if(lastDay!==today()) return refreshDay()
        const task=dailyOn(database.daily.get(id))
        task.items.forEach(item=>item.done=!task.done)
        return saveDaily(id,{...task,done:!task.done})
      }
      case 'dailyDelete':
        if(confirm('确认删除每日任务「'+database.daily.get(id).name+'」？历史记录会保留。')) await saveDaily(id)
        return
      case 'draw':return randomDialog()
      case 'edit':return editor(t)
      case 'part':return addPart()
      case 'remove':el.closest('.control').remove();return average()
      case 'delete':
        if(confirm('确认删除「'+t.name+'」？历史记录会保留。')) await saveChange('delete',{id})
        return
      case 'toggle':
        await saveChange('update',{...t,progress:pending(t)?100:0})
        return
      case 'prev':case 'next':{
        const d=dateOf(month+'-01')
        d.setMonth(d.getMonth()+(act==='next'?1:-1))
        month=localDay(d).slice(0,7);break
      }
      case 'now':month=today().slice(0,7);break
      case 'date':{
        const list=[...state.tasks.values()].filter(t=>deadline(t.due)===id)
        const rows=list.map(taskRow).join('')||'<p>当天没有截止任务</p>'
        return dialog(id+' · 截止任务',rows+btn('dated:'+id,icon('plus')+'新建任务','primary'))
      }
      case 'dated':return editor(null,id)
      case 'today':case 'week':{
        end=today()
        const d=dateOf(end)
        d.setDate(d.getDate()-(act==='week'?6:0))
        start=localDay(d);break
      }
      case 'range':return range()
      case 'export':{
        const a=document.createElement('a')
        a.href=URL.createObjectURL(new Blob([JSON.stringify(pack(database),null,2)],{type:'application/json'}))
        a.download='Ordivium-'+today()+'.json'
        a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),5000)
        return
      }
      case 'migration':
      case 'restore':{
        const file=await storageLayer.backup(act==='migration'?'migrationBackup':'backup')
        check(file,'还没有可恢复的备份')
        return replace(file)
      }
    }
    render()
    ;[...document.querySelectorAll('[data-act]')].find(x=>x.dataset.act===el.dataset.act)?.focus({preventScroll:true})
  })
})
async function init(){
  try{
    database=await storageLayer.open()
    state=replay(database)
    render()
    ready=true
  }catch(e){
    main.textContent='无法读取本地数据，已停止写入。请检查浏览器存储权限后刷新。'+e.message
  }
}
let lastDay=today()
function refreshDay(){
  if(ready&&lastDay!==today()&&!modal.open){
    if(start===lastDay&&end===start) start=end=today()
    if(month===lastDay.slice(0,7)) month=today().slice(0,7)
    lastDay=today()
    reasonDrafts.clear()
    render()
  }
}
setInterval(refreshDay,30000)
document.addEventListener('visibilitychange',refreshDay)
modal.addEventListener('close',refreshDay)
init()
