import {scoreSelfMarks,type MarkingPart} from './centre-self-evaluation';

export function parseAiEvaluation(response: string, parts: MarkingPart[], maximumHalf: number, answers: string[]) {
 if(response.length>12000) return null;
 try {
  const value=JSON.parse(response.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));
  if(typeof value.feedback!=='string'||!value.feedback.trim()||value.feedback.length>3000||
     typeof value.revision!=='string'||!value.revision.trim()||value.revision.length>1200||
     typeof value.uncertain!=='boolean') return null;
  const marks: unknown=parts.length===1&&Array.isArray(value.awards)&&value.awards.every((value:unknown)=>typeof value==='number')?[value.awards]:value.awards;
  const score=scoreSelfMarks(parts,marks);
  if(!score||score.maximum!==maximumHalf) return null;
  const awards=marks as (number[]|null)[];
  if(awards.some((part,index)=>!answers[index]?.trim()&&part?.some(mark=>mark>0))) return null;
  return {feedback:value.feedback as string,revision:value.revision as string,uncertain:value.uncertain as boolean,
   earned:score.earned/2,maximum:score.maximum/2,awards};
 } catch {return null;}
}
