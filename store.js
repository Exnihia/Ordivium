const areas = ['物理','业余学习','娱乐']
const pad = n => String(n).padStart(2,'0')
const localDay = d => [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
const today = () => localDay(new Date())
const dateOf = day => new Date(day+'T12:00:00')
const days = (a,b) => Math.round((dateOf(a)-dateOf(b))/86400000)
function deadline(due){
  if(!due || due.length===10) return due
  const d=dateOf(due+'-01')
  d.setMonth(d.getMonth()+1,0)
  return localDay(d)
}
const uid=()=>crypto.randomUUID()
const validId=s=>typeof s==='string' && /^[a-f0-9-]{36}$/.test(s)
const validDay=s=>typeof s==='string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(s) && localDay(dateOf(s))===s
const percent=n=>Number.isInteger(n)&&n>=0&&n<=100
const named=s=>typeof s==='string' && s.trim() && s.length<=120
function check(ok,message='事件或任务数据无效'){
  if(!ok) throw Error(message)
}
const format='ordivium-hybrid-v3'
const emptyData=()=>({groups:new Map(),tasks:new Map(),events:[],daily:new Map()})
const pack=db=>({format,groups:[...db.groups.values()],tasks:[...db.tasks.values()],events:db.events,daily:[...db.daily.values()]})
function detailsOn(task,day){
  const dates=Object.keys(task.details||{}).filter(d=>d<=day)
  return dates.length?task.details[dates.sort().at(-1)]:[]
}
function dailyOn(task,day=today()){
  const result=task.records[day]
  const items=detailsOn(task,day).map((name,i)=>({name,done:result===true||!!task.checks?.[day]?.includes(i)}))
  return {id:task.id,name:task.name,items,done:result===true,reason:typeof result==='string'?result:''}
}
function editDetails(items,text){
  const remaining=items.slice()
  return text.split('\n').map(s=>s.trim()).filter(Boolean).map(name=>{
    const index=remaining.findIndex(item=>item.name===name)
    return index<0?{name,done:false}:remaining.splice(index,1)[0]
  })
}
function dailyList(db,day=today(),now=today()){
  return [...db.daily.values()].filter(t=>t.created<=day&&
    (!t.deleted||day<t.deleted||(day===t.deleted&&day<now))).map(t=>dailyOn(t,day))
}
function validateDaily(t){
  check(validId(t?.id)&&named(t.name),'请填写每日任务名称')
  check(validDay(t.created)&&(t.deleted===null||validDay(t.deleted)&&t.deleted>=t.created)&&
    t.records&&typeof t.records==='object'&&!Array.isArray(t.records),'每日任务日期或记录无效')
  for(const [day,value] of Object.entries(t.records)){
    check(validDay(day)&&day>=t.created&&(!t.deleted||day<=t.deleted)&&
      (value===true||typeof value==='string'&&value.trim()&&value.length<=500),'每日任务状态或原因无效')
  }
  if(t.details===undefined&&t.checks===undefined) return
  for(const map of [t.details,t.checks]){
    check(map&&typeof map==='object'&&!Array.isArray(map),'每日任务详情无效')
    for(const day of Object.keys(map)) check(validDay(day)&&day>=t.created&&(!t.deleted||day<=t.deleted),'详情日期无效')
  }
  for(const names of Object.values(t.details)){
    check(Array.isArray(names)&&names.every(s=>named(s)&&!/[\r\n]/.test(s)),'每件事请填写一行，最多 120 字')
  }
  for(const [day,indexes] of Object.entries(t.checks)){
    const size=detailsOn(t,day).length
    check(t.records[day]!==true&&Array.isArray(indexes)&&indexes.length>0&&indexes.length<size&&
      new Set(indexes).size===indexes.length&&indexes.every(i=>Number.isInteger(i)&&i>=0&&i<size),'每日勾选记录无效')
  }
}
function changeDaily(db,id,values,day=today()){
  const daily=new Map(db.daily)
  const old=id?daily.get(id):{id:uid(),created:day,deleted:null,records:{}}
  check(old&&!old.deleted&&old.created<=day,'每日任务不存在或日期无效')
  const task={...old,records:{...old.records}}
  if(values){
    const {name,done,reason,items=dailyOn(old,day).items}=values
    check(typeof done==='boolean'&&typeof reason==='string','每日任务状态或原因无效')
    task.name=name.trim()
    // 仅在清单变化时保存一份模板，部分完成时只存当天勾选的位置。
    if(items.length||old.details){
      task.details={...old.details}
      task.checks={...old.checks}
      delete task.details[day]
      const previous=detailsOn(task,day)
      if(previous.length!==items.length||items.some((item,i)=>item.name!==previous[i])){
        task.details[day]=items.map(item=>item.name)
      }
      const checked=items.flatMap((item,i)=>item.done?[i]:[])
      if(!done&&checked.length&&checked.length<items.length) task.checks[day]=checked
      else delete task.checks[day]
    }
    // 每天只存完成标记或原因，无记录即未完成。
    if(done||reason.trim()) task.records[day]=done||reason.trim()
    else delete task.records[day]
  }else task.deleted=day
  validateDaily(task)
  daily.set(task.id,task)
  return {...db,daily}
}
function validateStamp(e,ids,version){
  check(e.version===version && validId(e.id) && !ids.has(e.id) && validDay(e.day)
    && typeof e.at==='string' && Number.isFinite(Date.parse(e.at)))
  ids.add(e.id)
}
function validateTask(t,groups){
  check(validId(t.id)&&groups.has(t.group)&&named(t.name),'请检查任务名称和子板块')
  check(typeof t.people==='string' && typeof t.work==='string' && Array.isArray(t.parts))
  check(t.kind==='无限期'?t.due==='':['硬性','软性'].includes(t.kind)&&typeof t.due==='string'
    && validDay(t.due.length===7?t.due+'-01':t.due),'请填写有效的截止日期或月份')
  const ids=new Set()
  for(const p of t.parts){
    check(validId(p.id)&&!ids.has(p.id)&&named(p.name),'请检查小任务名称')
    ids.add(p.id)
  }
}
// 表单操作与旧版迁移共用同一套写入规则。数据库行不存百分比。
function applyCommand(db,current,{type,data:t,id=uid(),at=new Date().toISOString(),day=today()}){
  check(validId(t.id)&&!db.groups.has(t.id))
  const old=current.get(t.id)
  if(type==='group'){
    check(!db.tasks.has(t.id)&&areas.includes(t.area)&&named(t.name),'请填写有效的子板块名称')
    check(![...db.groups.values()].some(g=>g.area===t.area&&g.name===t.name),'该板块已有同名子板块')
    db.groups.set(t.id,{...t,position:db.groups.size})
    return
  }
  if(type==='delete'){
    check(old)
    db.tasks.set(t.id,{...db.tasks.get(t.id),deletedDay:day})
    current.delete(t.id)
    return
  }
  check(type==='create'?!db.tasks.has(t.id):type==='update'&&old&&old.group===t.group)
  validateTask(t,db.groups)
  check(percent(t.progress)&&t.parts.every(p=>percent(p.progress)),'请检查任务进度')
  const {progress,parts,...fields}=t
  const row={...fields,parts:parts.map(({id,name})=>({id,name})),deletedDay:null}
  if(!old||JSON.stringify(row)!==JSON.stringify(db.tasks.get(t.id))) db.tasks.set(t.id,row)
  const changed=parts.filter(p=>p.progress!==(old?.parts.find(x=>x.id===p.id)?.progress??0))
  if(!old||progress!==old.progress||changed.length){
    const kind=!old?'create':progress===100&&old.progress!==100?'complete':'progress'
    db.events.push({version:2,id,at,day,type:kind,data:{id:t.id,name:t.name,progress,parts:changed}})
  }
  current.set(t.id,t)
}
function prepare(db,state,batch){
  const next={...db,groups:new Map(db.groups),tasks:new Map(db.tasks),events:db.events.slice()}
  const current=new Map(state.tasks)
  for(const command of batch) applyCommand(next,current,command)
  return next
}
function transition(a,b){
  return b===100?'完成任务':(a===100?'重新打开 · ':'')+a+'% → '+b+'%'
}
// 进度只从日志推导。历史记录使用事件名称，截止提醒使用数据库中的最新期限。
function replay(db,until='9999-12-31'){
  const {groups,events}=db
  const tasks=new Map(),changes=[],ids=new Set(),totals=new Map(),parts=new Map()
  for(const e of events){
    validateStamp(e,ids,2)
    if(e.day>until) break
    const t=e.data,row=db.tasks.get(t.id),before=totals.get(t.id)
    check(row&&named(t.name)&&percent(t.progress)&&Array.isArray(t.parts))
    const kind=before===undefined?'create':t.progress===100&&before!==100?'complete':'progress'
    check(e.type===kind)
    if(kind==='create') parts.set(t.id,new Map())
    const values=parts.get(t.id),seen=new Set(),task={id:t.id,name:t.name,group:row.group}
    for(const p of t.parts){
      check(validId(p.id)&&!seen.has(p.id)&&named(p.name)&&percent(p.progress))
      seen.add(p.id)
      const prev=values.get(p.id)??0
      check(prev!==p.progress)
      values.set(p.id,p.progress)
      changes.push({day:e.day,task,label:'小任务「'+p.name+'」 · '+transition(prev,p.progress)})
    }
    check(before!==t.progress||seen.size)
    if(before!==t.progress){
      const label=before===undefined?'创建任务 · '+t.progress+'%':transition(before,t.progress)
      changes.push({day:e.day,task,label})
      if(before===undefined&&t.progress===100) changes.push({day:e.day,task,label:'完成任务'})
    }
    totals.set(t.id,t.progress)
  }
  if(until==='9999-12-31') check(totals.size===db.tasks.size,'缺少任务创建事件')
  for(const [id,progress] of totals){
    const row=db.tasks.get(id)
    if(row.deletedDay&&row.deletedDay<=until) continue
    tasks.set(id,{...row,progress,parts:row.parts.map(p=>({...p,progress:parts.get(id).get(p.id)??0}))})
  }
  return {groups,tasks,changes}
}
function unpack(file){
  const db=emptyData()
  check(Array.isArray(file?.events))
  if(file.format==='xingji-events-v1'){
    const ids=new Set(),current=new Map()
    for(const e of file.events){
      validateStamp(e,ids,1)
      applyCommand(db,current,e)
    }
  }else{
    check([format,'ordivium-hybrid-v2','xingji-hybrid-v2'].includes(file.format)&&Array.isArray(file.groups)&&Array.isArray(file.tasks),'文件格式或版本不支持')
    if(file.format===format){
      check(Array.isArray(file.daily),'缺少每日任务数据')
      for(const task of file.daily){
        validateDaily(task)
        check(!db.daily.has(task.id),'每日任务标识重复')
        db.daily.set(task.id,task)
      }
    }
    const current=new Map()
    for(const g of file.groups) applyCommand(db,current,{type:'group',data:g})
    for(const t of file.tasks){
      validateTask(t,db.groups)
      check(!db.groups.has(t.id)&&!db.tasks.has(t.id)&&(t.deletedDay===null||validDay(t.deletedDay)))
      check(!('progress' in t)&&t.parts.every(p=>!('progress' in p)))
      db.tasks.set(t.id,t)
    }
    db.events=file.events
  }
  replay(db)
  return db
}
const storageLayer=(()=>{
  let db,revision
  const stores=['groups','tasks','events','meta']
  function writeRows(tx,next,previous){
    if(next.daily!==previous?.daily){
      const meta=tx.objectStore('meta')
      if(!previous) meta.delete(dailyKeys())
      for(const [id,row] of next.daily) if(previous?.daily.get(id)!==row) meta.put(row,'daily:'+id)
    }
    if(previous&&next.tasks===previous.tasks&&next.groups===previous.groups&&next.events===previous.events) return
    for(const name of ['groups','tasks']){
      const table=tx.objectStore(name)
      if(!previous) table.clear()
      for(const [id,row] of next[name]) if(previous?.[name].get(id)!==row) table.put(row)
    }
    const log=tx.objectStore('events')
    if(!previous) log.clear()
    for(const e of next.events.slice(previous?.events.length??0)) log.add(e)
  }
  const dailyKeys=()=>IDBKeyRange.bound('daily:','daily;',false,true)
  async function open(){
    db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('xingji',2)
      let failure
      req.onblocked=()=>reject(Error('请关闭其他 Ordivium 窗口后刷新，以完成数据库升级'))
      req.onupgradeneeded=e=>{
        const tx=req.transaction
        for(const name of ['groups','tasks']) req.result.createObjectStore(name,{keyPath:'id'})
        if(!e.oldVersion){
          req.result.createObjectStore('events',{autoIncrement:true})
          req.result.createObjectStore('meta')
          return
        }
        // 备份、转换和版本升级同事务提交，失败时整个数据库回到 v1。
        const all=tx.objectStore('events').getAll()
        all.onsuccess=()=>{
          try{
            const original={format:'xingji-events-v1',events:all.result}
            const meta=tx.objectStore('meta')
            meta.put(original,'migrationBackup')
            writeRows(tx,unpack(original))
            meta.put(uid(),'revision')
          }catch(err){ failure=err;tx.abort() }
        }
      }
      req.onerror=()=>reject(failure||req.error)
      req.onsuccess=()=>{
        req.result.onversionchange=()=>req.result.close()
        resolve(req.result)
      }
    })
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(stores)
      const [groups,tasks,events]=stores.slice(0,3).map(name=>tx.objectStore(name).getAll())
      const rev=tx.objectStore('meta').get('revision')
      const daily=tx.objectStore('meta').getAll(dailyKeys())
      tx.onabort=()=>reject(tx.error||Error('读取失败'))
      tx.oncomplete=()=>{
        try{
          const data=unpack({format,groups:groups.result.sort((a,b)=>a.position-b.position),tasks:tasks.result,events:events.result,
            daily:daily.result})
          revision=rev.result
          resolve(data)
        }catch(err){reject(err)}
      }
    })
  }
  function write(next,previous,replace){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(stores,'readwrite')
      const meta=tx.objectStore('meta'),req=meta.get('revision'),nextRevision=uid()
      let failure
      req.onsuccess=()=>{
        try{
          check(req.result===revision,'其他窗口已修改数据，请复制未保存的输入后刷新')
          if(replace) meta.put(pack(previous),'backup')
          writeRows(tx,next,replace?null:previous)
          meta.put(nextRevision,'revision')
        }catch(err){failure=err;tx.abort()}
      }
      tx.onabort=()=>reject(failure||tx.error||Error('写入失败，请检查存储空间'))
      tx.oncomplete=()=>{revision=nextRevision;resolve()}
    })
  }
  function backup(key='backup'){
    return new Promise((resolve,reject)=>{
      const req=db.transaction('meta').objectStore('meta').get(key)
      req.onsuccess=()=>resolve(req.result)
      req.onerror=()=>reject(req.error)
    })
  }
  return {open,write,backup}
})()
