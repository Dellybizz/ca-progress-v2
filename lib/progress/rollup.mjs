const fields=["completed_at","revision_1_at","revision_2_at","test_1_at","test_2_at"];
// A group chapter is complete at a milestone only when every child has completed it.
export function rollupStageState(parent,children){
  if(!children.length)return parent;
  return Object.fromEntries(fields.map(field=>[field,children.every(state=>Boolean(state[field]))?children.map(state=>state[field]).sort().at(-1):null]));
}
export function rollupChapterStates(parents,units){
  const byParent=new Map();
  for(const unit of units){const list=byParent.get(unit.parentChapterId)??[];list.push(unit.state);byParent.set(unit.parentChapterId,list);}
  return parents.map(parent=>({...parent,state:rollupStageState(parent.state,byParent.get(parent.id)??[])}));
}
