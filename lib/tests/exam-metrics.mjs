export function summarizeExams(attempts) {
 const charts=new Map(),chapters=new Map(),mistakes=new Map(),seen=new Set();
 let evaluated=0,first=0,retakes=0,attempted=0,unattempted=0,elapsed=0,timeCount=0;
 for(const attempt of attempts){
  if(attempt.submittedAt===null||seen.has(attempt.id))continue;
  seen.add(attempt.id);
  if(attempt.number===1)first++;else retakes++;
  if(attempt.startedAt!==null&&attempt.startedAt<=attempt.submittedAt){
   elapsed+=Math.max(0,Math.min(attempt.submittedAt,attempt.deadline)-attempt.startedAt);timeCount++;
  }
  if(attempt.score!==null&&attempt.maximum>0){
   evaluated++;
   const key=JSON.stringify([attempt.level,attempt.format,attempt.mode,attempt.maximum,attempt.difficulty]);
   const group=charts.get(key)??[];
   group.push(attempt);charts.set(key,group);
  }
  for(const line of attempt.lines){
   if(line.method==='omitted')unattempted+=line.maximum;
   if(line.method!=='excluded'&&line.attempted)attempted+=line.maximum;
   if(line.awarded===null||!['faculty','objective','omitted'].includes(line.method))continue;
   const subject=line.subject??'Unclassified',chapter=line.chapter??'Unclassified';
   const key=JSON.stringify([subject,chapter]);
   const row=chapters.get(key)??{subject,chapter,earned:0,maximum:0,lost:0,omitted:0,questionId:line.questionId,revision:line.questionRevision};
   row.earned+=line.awarded;row.maximum+=line.maximum;
   if(line.method==='omitted')row.omitted+=line.maximum;
   else row.lost+=line.maximum-line.awarded;
   chapters.set(key,row);
   const signature=JSON.stringify([line.questionId,line.questionRevision]);
   if(!mistakes.has(signature))mistakes.set(signature,line.method==='omitted'||line.awarded>=line.maximum?null:
    {attemptId:attempt.id,subject,chapter,questionId:line.questionId,revision:line.questionRevision,lost:line.maximum-line.awarded,
      category:line.method==='objective'?'Incorrect objective response':'Faculty-scored marks lost'});
  }
 }
 const cohorts=[...charts].map(([key,rows])=>{
  const trend=[...rows].reverse().map(row=>({id:row.id,date:row.submittedAt,percent:100*row.score/row.maximum,
   objective:row.objective.maximum?100*row.objective.awarded/row.objective.maximum:null,
   written:row.written.maximum?100*row.written.awarded/row.written.maximum:null}));
  const values=trend.map(row=>row.percent);
  return {key,trend,average:values.reduce((a,b)=>a+b,0)/values.length,best:Math.max(...values),
   improvement:values.length<2?null:values.at(-1)-values[0]};
 });
 return {cohorts,evaluated,first,retakes,attempted,unattempted,elapsed,timeCount,
  chapters:[...chapters.values()].sort((a,b)=>(b.lost+b.omitted)-(a.lost+a.omitted)),
  mistakes:[...mistakes.values()].filter(Boolean)};
}
