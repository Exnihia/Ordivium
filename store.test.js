// 仅使用 Node 内置模块，隔离运行浏览器端的纯事件逻辑。
const {test}=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const code=require('node:fs').readFileSync(__dirname+'/store.js','utf8')
const {uid,prepare,replay,deadline,pack,unpack,changeDaily,dailyList,editDetails}=vm.runInNewContext(
  code+'\n;({uid,prepare,replay,deadline,pack,unpack,changeDaily,dailyList,editDetails})',{crypto:require('node:crypto')}
)
const group={id:uid(),area:'物理',name:'练习'}
const task={id:uid(),group:group.id,name:'练习题',people:'',work:'',kind:'软性',due:'2028-02',
  progress:0,parts:[{id:uid(),name:'第一题',progress:0}]}
const event=(day,type,data)=>({version:1,id:uid(),at:new Date().toISOString(),type,data,day:'2028-02-'+day})
const legacy=events=>({format:'xingji-events-v1',events})
const log=[event('01','group',group),event('01','create',task),
  event('03','update',{...task,progress:100,parts:[{...task.parts[0],progress:100}]}),
  event('04','update',task),event('05','delete',{id:task.id})]

test('按本地日期回看完成、重新打开和删除，导出再导入保留历史',()=>{
  const restored=unpack(JSON.parse(JSON.stringify(pack(unpack(legacy(log))))))
  const snapshot=day=>replay(restored,'2028-02-'+day)
  assert.equal(snapshot('02').tasks.get(task.id).progress,0)
  assert.equal(snapshot('03').tasks.get(task.id).progress,100)
  assert.match(snapshot('03').changes.at(-2).label,/第一题/)
  assert.equal(snapshot('04').tasks.get(task.id).progress,0)
  assert.match(snapshot('04').changes.at(-1).label,/重新打开/)
  assert.equal(snapshot('05').tasks.size,0)
  assert.equal(restored.events.map(e=>e.type).join(','),'create,complete,progress')
})
test('旧版混合备份导入后以 Ordivium 格式导出，保留全部记录',()=>{
  const file=pack(unpack(legacy(log)))
  assert.equal(file.format,'ordivium-hybrid-v3')
  assert.deepEqual(pack(unpack({...file,format:'ordivium-hybrid-v2',daily:undefined})),file)
  assert.deepEqual(pack(unpack({...file,format:'xingji-hybrid-v2'})),file)
})
test('月份截止日期兼容闰年及跨年',()=>{
  assert.equal(deadline('2028-02'),'2028-02-29')
  assert.equal(deadline('2027-02'),'2027-02-28')
  assert.equal(deadline('2027-12'),'2027-12-31')
  assert.equal(deadline(''),'')
})
test('拒绝孤立任务、重复事件、错误版本、无效日期和无效进度',()=>{
  assert.equal(unpack(legacy([])).events.length,0)
  assert.throws(()=>unpack(legacy([log[1]])))
  assert.throws(()=>unpack(legacy([...log,log[0]])))
  assert.throws(()=>unpack({...pack(unpack(legacy(log))),format:'unknown'}))
  for(const patch of [{due:'2028-02-30'},{due:'2028-13'},{progress:-1},{progress:101},{name:' '}]){
    assert.throws(()=>unpack(legacy([log[0],event('01','create',{...task,...patch})])))
  }
})

test('资料和小任务结构直接保存，进度只从事件还原',()=>{
  let db=unpack(legacy(log.slice(0,2)))
  const update=data=>{db=prepare(db,replay(db),[{type:'update',data}])}
  const renamed={...task,name:'新名称',work:'新备注',due:'2028-03',parts:[...task.parts,{id:uid(),name:'第二题',progress:0}]}
  update(renamed)
  assert.equal(db.events.length,1)
  assert.equal(replay(db).changes[0].task.name,task.name)
  const changed={...renamed,parts:[renamed.parts[0],{...renamed.parts[1],progress:25}]}
  update(changed)
  update(changed)
  assert.equal(db.events.length,2)
  assert.equal(db.events[1].type,'progress')
  assert.equal(db.events[1].data.parts.length,1)
  assert.ok(!('work' in db.events[1].data))
  const saved=pack(db)
  assert.ok(!JSON.stringify(saved.tasks).includes('"progress"'))
  const state=replay(unpack(JSON.parse(JSON.stringify(saved))))
  assert.equal(state.tasks.get(task.id).parts[1].progress,25)
  assert.equal(state.tasks.get(task.id).work,'新备注')
  assert.equal(state.changes.length,2)
  update({...changed,parts:[]})
  assert.equal(db.events.length,2)
  assert.equal(replay(db).tasks.get(task.id).parts.length,0)
})
test('混合备份拒绝缺失的记录、重复事件、错误类型和冲突的进度来源',()=>{
  const saved=pack(unpack(legacy(log)))
  const [first,second]=saved.events
  for(const patch of [{groups:[]},{tasks:[]},{events:[]},{events:[first,first]},
    {events:[first,{...second,type:'progress'}]},{tasks:[{...saved.tasks[0],progress:80}]}]){
    assert.throws(()=>unpack({...saved,...patch}))
  }
})

test('每日任务按日期覆盖，空白日默认未完成，删除后历史仍可回看',()=>{
  const initial=unpack(legacy(log))
  const values={name:'散步',done:false,reason:'下雨'}
  const day=n=>'2028-03-0'+n
  let db=changeDaily(initial,null,values,day(2))
  const [id]=db.daily.keys()
  db=changeDaily(db,id,{...values,reason:'出差'},day(2))
  db=changeDaily(db,id,{...values,done:true},day(4))
  db=changeDaily(db,id,{...values,reason:''},day(4))
  assert.equal(dailyList(db,day(4))[0].done,false)
  db=changeDaily(db,id,{...values,done:true},day(4))
  db=changeDaily(db,id,null,day(5))
  assert.equal(db.events,initial.events)
  assert.equal(Object.keys(db.daily.get(id).records).length,2)
  db=unpack(JSON.parse(JSON.stringify(pack(db))))
  const list=n=>dailyList(db,day(n),day(6))
  assert.equal(list(1).length,0)
  assert.equal(list(2)[0].reason,'出差')
  assert.equal(list(3)[0].done,false)
  assert.equal(list(3)[0].reason,'')
  assert.equal(list(4)[0].done,true)
  assert.equal(list(4)[0].reason,'')
  assert.equal(dailyList(db,day(5),day(5)).length,0)
  assert.equal(list(6).length,0)
})
test('拒绝损坏或重复的每日任务，不修改原数据',()=>{
  const file=pack(unpack(legacy([])))
  const row={id:uid(),name:'散步',created:'2028-03-02',deleted:null,records:{}}
  for(const daily of [null,[row,row],[{...row,deleted:'2028-03-01'}],
    [{...row,records:{'2028-03-01':true}}],[{...row,records:{'2028-03-02':30}}]]){
    assert.throws(()=>unpack({...file,daily}))
  }
  assert.equal(file.daily.length,0)
})
test('每日清单按天保存部分完成、原因和当时的事项，不追加事件',()=>{
  const first='2028-04-01',second='2028-04-02',third='2028-04-03'
  const initial=unpack(legacy([]))
  const items=editDetails([],'热身\n慢跑\n拉伸')
  const values={name:'锻炼',items,done:false,reason:'下雨'}
  let db=changeDaily(initial,null,values,first)
  const [id]=db.daily.keys()
  items[1].done=true
  db=changeDaily(db,id,values,first)
  const reordered=editDetails(items,'慢跑\n热身\n拉伸')
  assert.equal(reordered[0].done,true)
  db=changeDaily(db,id,{...values,items:reordered},first)
  assert.equal(dailyList(db,second)[0].items.some(i=>i.done),false)
  db=changeDaily(db,id,{...values,items:editDetails([],'跳绳\n热身'),done:true},second)
  db=changeDaily(db,id,{...dailyList(db,third)[0],done:true},third)
  assert.equal(db.events,initial.events)
  const file=JSON.parse(JSON.stringify(pack(db)))
  assert.deepEqual(file.daily[0].checks,{[first]:[0]})
  assert.equal(Object.keys(file.daily[0].details).length,2)
  const restored=unpack(file)
  const day=dailyList(restored,first)[0]
  assert.equal(day.reason,'下雨')
  assert.equal(day.done,false)
  assert.equal(day.items[0].name,'慢跑')
  assert.equal(day.items[0].done,true)
  assert.equal(dailyList(restored,second)[0].items.every(i=>i.done),true)
  for(const invalid of [[3],[0,0],[-1],['1'],[0,1,2]]){
    file.daily[0].checks[first]=invalid
    assert.throws(()=>unpack(file))
  }
})
