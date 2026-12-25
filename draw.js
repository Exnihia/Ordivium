// 无限期保留基础权重，逾期加成封顶，避免陈旧任务长期占据推荐。
function urgencyWeight(task,day){
  if(!task.due) return 1
  const left=days(deadline(task.due),day)
  const weight=left<0?15+Math.min(-left,7):1+14/(left+1)
  return task.kind==='硬性'?weight*1.5:weight
}

function drawTask(state,pool,previous,day=today(),random=Math.random){
  const candidates=[...state.tasks.values()].filter(t=>
    t.progress<100 && (!pool.area||state.groups.get(t.group).area===pool.area)
    && (t.kind==='硬性'||(t.kind==='软性'?pool.soft:pool.open)))
  const choices=candidates.filter(t=>candidates.length===1||t.id!==previous)
  const weights=choices.map(t=>urgencyWeight(t,day))
  let ticket=random()*weights.reduce((sum,w)=>sum+w,0)
  for(const [i,t] of choices.entries()){
    ticket-=weights[i]
    if(ticket<0) return {task:t,count:candidates.length}
  }
  return {task:choices.at(-1),count:candidates.length}
}
