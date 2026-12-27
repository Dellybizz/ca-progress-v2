import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/data-view";
import {Icon} from '@/components/ui/icon';
import type {StudyBuddyComparisonItem,StudyBuddyOwnerSummary} from '@/lib/study-buddy/comparison';

export function studyTime(value:number) {
  const minutes=Math.max(0,Math.floor(value));
  return minutes>=60?`${Math.floor(minutes/60)}h${minutes%60?` ${minutes%60}m`:''}`:`${minutes}m`;
}
function metric(value:number|null|undefined,days=false) {
  return value==null?<span className="buddy-not-shared"><Icon name="lock" size={14}/>Not shared</span>:days?`${value} days`:studyTime(value);
}
export function StudyBuddyComparison({item,owner,name}:{item?:StudyBuddyComparisonItem;owner?:StudyBuddyOwnerSummary;name:string}) {
  return <section className="buddy-surface buddy-comparison" aria-label="Shared progress">
    <h3>Your shared progress</h3>
    <Table label="Shared progress comparison" layout="scroll" scrollClassName="buddy-table-wrap"><TableHeader><TableRow><TableHead scope="col">Metric</TableHead><TableHead scope="col">You</TableHead><TableHead scope="col">{name}</TableHead></TableRow></TableHeader><TableBody>
      <TableRow><TableHead scope="row">Today</TableHead><TableCell>{owner?studyTime(owner.todayStudyMinutes):'—'}</TableCell><TableCell>{metric(item?.todayStudyMinutes)}</TableCell></TableRow>
      <TableRow><TableHead scope="row">Last 7 days</TableHead><TableCell>{owner?studyTime(owner.weekStudyMinutes):'—'}</TableCell><TableCell>{metric(item?.weekStudyMinutes)}</TableCell></TableRow>
      <TableRow><TableHead scope="row">Current streak</TableHead><TableCell>{owner?`${owner.currentStreakDays} days`:'—'}</TableCell><TableCell>{metric(item?.currentStreakDays,true)}</TableCell></TableRow>
      <TableRow><TableHead scope="row">Weekly target</TableHead><TableCell>{item?.weeklyTargetMinutes==null?'—':studyTime(item.weeklyTargetMinutes)}</TableCell><TableCell>{metric(item?.weeklyTargetMinutes)}</TableCell></TableRow>
    </TableBody></Table>
    <p className="sr-only">Metrics appear only when the buddy has permitted that relationship field.</p>
  </section>;
}

