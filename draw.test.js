const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const code=['store.js','draw.js'].map(file=>readFileSync(__dirname+'/'+file,'utf8')).join('\n')
const {drawTask,urgencyWeight}=require('node:vm').runInNewContext(code+'\n;({drawTask,urgencyWeight})')
const day='2028-02-29'
const pool={area:'',soft:true,open:true}
const groups=new Map(['物理','业余学习','娱乐'].map(area=>[area,{area}]))
const tasks=new Map([
  ['a',{id:'a',group:'物理',kind:'硬性',due:day,progress:0}],
  ['b',{id:'b',group:'业余学习',kind:'软性',due:'2028-02',progress:20}],
  ['c',{id:'c',group:'娱乐',kind:'无限期',due:'',progress:0}],
  ['d',{id:'d',group:'娱乐',kind:'硬性',due:day,progress:100}]
])
const draw=(options={},previous,roll=0)=>drawTask({tasks,groups},{...pool,...options},previous,day,()=>roll)

test('月底、逾期上限和截止类型影响权重',()=>{
  const weight=due=>urgencyWeight({kind:'软性',due},day)
  assert.equal(weight('2028-02'),15)
  assert.equal(weight('2028-02-28'),16)
  assert.equal(weight('2027-02'),22)
  assert.equal(weight('2028-03-01'),8)
  assert.equal(urgencyWeight(tasks.get('a'),day),22.5)
  assert.equal(urgencyWeight(tasks.get('c'),day),1)
})
test('按权重区间抽取，排除已完成任务',()=>{
  const counts={a:0,b:0,c:0}
  for(let i=0;i<77;i++) counts[draw({},undefined,(i+.5)/77).task.id]++
  assert.deepEqual(counts,{a:45,b:30,c:2})
})
test('按板块和截止类型筛选，换一个时跳过当前项',()=>{
  assert.equal(draw({area:'物理'}).count,1)
  assert.equal(draw({area:'娱乐'}).task.id,'c')
  assert.equal(draw({area:'娱乐',open:false}).task,undefined)
  assert.equal(draw({soft:false,open:false}).count,1)
  assert.equal(draw({},'a').task.id,'b')
  assert.equal(draw({area:'物理'},'a').task.id,'a')
})
