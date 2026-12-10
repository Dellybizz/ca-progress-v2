// Flatten only AS-only parent groups; leave other chapter structures intact.
const asNumber=row=>{const m=/^AS\s+(\d+)$/i.exec(row.number);return m?Number(m[1]):null;};
export function orderAccountingRows(parents,unitsByParent){
  const standards=[],remaining=[];
  for(const parent of parents){
    const units=unitsByParent.get(parent.id)??[];
    if(units.length&&units.every(unit=>asNumber(unit)!==null))standards.push(...units);
    else remaining.push(parent);
  }
  return [...standards.sort((a,b)=>asNumber(a)-asNumber(b)),...remaining];
}
