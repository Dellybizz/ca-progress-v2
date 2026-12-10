// Count each independently trackable row once: units replace their parent headings.
export function trackableRows(parents,units){
 const parentIds=new Set(parents.map(row=>row.id));
 const includedUnits=units.filter(unit=>parentIds.has(unit.parentChapterId));
 const grouped=new Set(includedUnits.map(unit=>unit.parentChapterId));
 return [...new Map([...parents.filter(parent=>!grouped.has(parent.id)),...includedUnits].map(row=>[row.id,row])).values()];
}
export function summarizeTrackedRows(rows,subject="all",group="all"){
 const scoped=rows.filter(row=>(subject==="all"||row.subjectId===subject)&&(group==="all"||row.groupCode===group));
 return {total:scoped.length,completed:scoped.filter(row=>Boolean(row.state.completed_at)).length,revision1:scoped.filter(row=>Boolean(row.state.revision_1_at)).length,test1:scoped.filter(row=>Boolean(row.state.test_1_at)).length};
}
