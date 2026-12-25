// 仅使用 Node 内置模块，隔离运行浏览器端的纯事件逻辑。
const {test}=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const code=require('node:fs').readFileSync(__dirname+'/store.js','utf8')
const {uid,makeEvent,replay,deadline,pack,unpack}=vm.runInNewContext(
  code+'\n;({uid,makeEvent,replay,deadline,pack,unpack})',{crypto:require('node:crypto')}
)
const group={id:uid(),area:'物理',name:'练习'}
const task={id:uid(),group:group.id,name:'练习题',people:'',work:'',kind:'软性',due:'2028-02',
  progress:0,parts:[{id:uid(),name:'第一题',progress:0}]}
const event=(day,type,data)=>({...makeEvent(type,data),day:'2028-02-'+day})
const log=[event('01','group',group),event('01','create',task),
  event('03','update',{...task,progress:100,parts:[{...task.parts[0],progress:100}]}),
  event('04','update',task),event('05','delete',{id:task.id})]

test('按本地日期回看完成、重新打开和删除，导出再导入保留历史',()=>{
  const restored=unpack(JSON.parse(JSON.stringify(pack(log))))
  const snapshot=day=>replay(restored,'2028-02-'+day)
  assert.equal(snapshot('02').tasks.get(task.id).progress,0)
  assert.equal(snapshot('03').tasks.get(task.id).progress,100)
  assert.match(snapshot('03').changes.at(-2).label,/第一题/)
  assert.equal(snapshot('04').tasks.get(task.id).progress,0)
  assert.match(snapshot('04').changes.at(-1).label,/重新打开/)
  assert.equal(snapshot('05').tasks.size,0)
  assert.equal(snapshot('05').changes.at(-1).task.name,task.name)
})
test('月份截止日期兼容闰年及跨年',()=>{
  assert.equal(deadline('2028-02'),'2028-02-29')
  assert.equal(deadline('2027-02'),'2027-02-28')
  assert.equal(deadline('2027-12'),'2027-12-31')
  assert.equal(deadline(''),'')
})
test('拒绝孤立任务、重复事件、错误版本、无效日期和无效进度',()=>{
  assert.equal(unpack(pack([])).length,0)
  assert.throws(()=>unpack(pack([log[1]])))
  assert.throws(()=>unpack(pack([...log,log[0]])))
  assert.throws(()=>unpack({...pack(log),format:'unknown'}))
  for(const patch of [{due:'2028-02-30'},{due:'2028-13'},{progress:-1},{progress:101},{name:' '}]){
    assert.throws(()=>unpack(pack([log[0],event('01','create',{...task,...patch})])))
  }
})
