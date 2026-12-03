export function releaseGates(policy,manualAt,liveAt,isLive,now){
 const arrived=at=>Number.isSafeInteger(at)&&at>=0&&at<=now;
 const eventReady=!isLive||arrived(liveAt);
 const results=eventReady&&(policy?.mode==='immediate'||(policy?.mode==='scheduled'&&arrived(policy.resultAt))||
   (policy?.mode==='manual'&&arrived(manualAt)));
 return {results,solutions:results&&(policy?.answers==='on-result-release'||(policy?.answers==='scheduled'&&arrived(policy.answersAt)))};
}

export function objectiveAward(options,key,response,maximum,penalty){
 if(response===undefined)return 0;
 if(typeof key!=='string'||!options.includes(key)||!/^\d+$/.test(response)||!options[Number(response)]||
   !Number.isSafeInteger(penalty)||penalty<0)return null;
 return options[Number(response)]===key?maximum:-penalty;
}

export function choiceExclusions(groups,lines){
 const result=new Map(), byKey=new Map(lines.map(line=>[line.key,line]));
 for(const group of groups){
  if(!Array.isArray(group.itemKeys))continue;
  const attempted=group.itemKeys.filter(key=>byKey.get(key)?.attempted);
  const unresolved=!Number.isSafeInteger(group.choose)||group.choose<1||attempted.length>group.choose;
  for(const key of group.itemKeys) {
   if(unresolved)result.set(key,'pending');
   else if(!attempted.includes(key))result.set(key,'excluded');
  }
 }
 return result;
}
