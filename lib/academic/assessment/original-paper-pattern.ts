type Item = { key:string; marksHalf:number; format:string };
type Blueprint = { choices?:{ choose:number; itemKeys:string[] }[] };
type Pattern = {
  marks:number; objectiveMarks:number; durationMinutes:number;
  descriptive:{ compulsoryQuestionCount?:number; optionalQuestionCount?:number; chooseOptional?:number;
    marksPerQuestion?:number; sections?:{ chooseOptional:number; optionalQuestionNumbers:number[] }[] };
};

// Only reviewed, frozen choice metadata can establish a valid exam route.
export function matchesOriginalPaperPattern(items:Item[], blueprint:Blueprint, pattern:Pattern) {
  const objective = new Set(items.filter(item=>["mcq","case-mcq","true-false"].includes(item.format)).map(item=>item.key));
  const marks = new Map(items.map(item=>[item.key,item.marksHalf]));
  if (marks.size!==items.length || items.some(item=>!Number.isSafeInteger(item.marksHalf)||item.marksHalf<=0)) return false;
  const groups = blueprint.choices??[];
  const written=pattern.descriptive;
  const expected=written.sections?.map(section=>({choose:section.chooseOptional,size:section.optionalQuestionNumbers.length}))
    ?? [{choose:written.chooseOptional,size:written.optionalQuestionCount}];
  if(groups.length!==expected.length)return false;
  const grouped=new Set<string>();
  let excluded=0;
  for (const [index,group] of groups.entries()) {
    if(group.choose!==expected[index].choose||group.itemKeys.length!==expected[index].size)return false;
    const value=marks.get(group.itemKeys[0]);
    if(!value||(written.marksPerQuestion&&value!==written.marksPerQuestion*2))return false;
    for(const key of group.itemKeys) {
      if(grouped.has(key)||objective.has(key)||marks.get(key)!==value)return false;
      grouped.add(key);
    }
    excluded+=(group.itemKeys.length-group.choose)*value;
  }
  const compulsory=items.filter(item=>!objective.has(item.key)&&!grouped.has(item.key));
  if(written.compulsoryQuestionCount!==undefined&&
    (compulsory.length!==written.compulsoryQuestionCount||compulsory.some(item=>item.marksHalf!==2*written.marksPerQuestion!)))return false;
  const objectiveMarks=items.reduce((sum,item)=>sum+(objective.has(item.key)?item.marksHalf:0),0);
  return objectiveMarks===2*pattern.objectiveMarks&&items.reduce((sum,item)=>sum+item.marksHalf,0)-excluded===2*pattern.marks;
}
