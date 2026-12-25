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
function makeEvent(type,data){
  return {version:1,id:uid(),at:new Date().toISOString(),day:today(),type,data}
}
// 任务事件携带本次保存后的完整字段，保留旧版本供历史对照。
function replay(events,until='9999-12-31'){
  const groups=new Map(),tasks=new Map(),ids=new Set(),used=new Set(),changes=[]
  check(Array.isArray(events))
  for(const e of events){
    check(e.version===1 && validId(e.id) && !ids.has(e.id) && validDay(e.day)
      && typeof e.at==='string' && Number.isFinite(Date.parse(e.at)))
    ids.add(e.id)
    // 截止日快照只取连续前缀，避免系统时钟回拨造成孤立更新。
    if(e.day>until) break
    const t=e.data
    check(validId(t.id))
    if(e.type==='group'){
      check(areas.includes(t.area)&&named(t.name)&&!used.has(t.id),'请填写有效的子板块名称')
      check(![...groups.values()].some(g=>g.area===t.area && g.name===t.name),'该板块已有同名子板块')
      groups.set(t.id,t)
      used.add(t.id)
      continue
    }
    const old=tasks.get(t.id)
    if(e.type==='delete'){
      check(old)
      tasks.delete(t.id)
      changes.push({day:e.day,task:old,label:'删除任务'})
      continue
    }
    check(e.type==='create'?!used.has(t.id):e.type==='update'&&old&&old.group===t.group)
    check(groups.has(t.group)&&named(t.name)&&percent(t.progress),'请检查任务名称、子板块和进度')
    check(typeof t.people==='string' && typeof t.work==='string' && Array.isArray(t.parts))
    check(t.kind==='无限期'?t.due==='':['硬性','软性'].includes(t.kind)&&typeof t.due==='string'
      && validDay(t.due.length===7?t.due+'-01':t.due),'请填写有效的截止日期或月份')
    const partIds=new Set()
    for(const p of t.parts){
      check(validId(p.id)&&!partIds.has(p.id)&&named(p.name)&&percent(p.progress),'请检查小任务名称和进度')
      partIds.add(p.id)
      const prev=old?.parts.find(x=>x.id===p.id)
      if((prev?.progress??0)!==p.progress)
        changes.push({day:e.day,task:t,label:'小任务「'+p.name+'」 · '+transition(prev?.progress??0,p.progress)})
    }
    const label=!old?(t.progress===100?'完成任务':'创建任务 · '+t.progress+'%'):
      old.progress===t.progress?'编辑任务':transition(old.progress,t.progress)
    changes.push({day:e.day,task:t,label})
    tasks.set(t.id,t)
    used.add(t.id)
  }
  return {groups,tasks,changes}
}
function transition(a,b){
  return b===100?'完成任务':(a===100?'重新打开 · ':'')+a+'% → '+b+'%'
}
const format='xingji-events-v1'
const pack=events=>({format,events})
function unpack(file){
  check(file?.format===format,'文件格式或版本不支持')
  replay(file.events)
  return file.events
}
const storageLayer=(()=>{
  let db,revision
  async function open(){
    db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('xingji',1)
      req.onupgradeneeded=()=>{
        req.result.createObjectStore('events',{autoIncrement:true})
        req.result.createObjectStore('meta')
      }
      req.onerror=()=>reject(req.error)
      req.onsuccess=()=>resolve(req.result)
    })
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['events','meta'])
      const all=tx.objectStore('events').getAll()
      const rev=tx.objectStore('meta').get('revision')
      tx.onabort=()=>reject(tx.error)
      tx.oncomplete=()=>{
        revision=rev.result
        resolve(all.result)
      }
    })
  }
  function write(events,backup){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['events','meta'],'readwrite')
      const meta=tx.objectStore('meta'),log=tx.objectStore('events')
      const req=meta.get('revision'),next=uid()
      let failure
      req.onsuccess=()=>{
        try{
          check(req.result===revision,'其他窗口已修改数据，请复制未保存的输入后刷新')
          if(backup){
            meta.put(pack(backup),'backup')
            log.clear()
          }
          for(const e of events) log.add(e)
          meta.put(next,'revision')
        }catch(err){ failure=err; tx.abort() }
      }
      tx.onabort=()=>reject(failure||tx.error||Error('写入失败，请检查存储空间'))
      tx.oncomplete=()=>{revision=next;resolve()}
    })
  }
  function backup(){
    return new Promise((resolve,reject)=>{
      const req=db.transaction('meta').objectStore('meta').get('backup')
      req.onsuccess=()=>resolve(req.result)
      req.onerror=()=>reject(req.error)
    })
  }
  return {open,write,backup}
})()
