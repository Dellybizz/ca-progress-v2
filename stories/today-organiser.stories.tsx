import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { TodayPlanClient } from "../components/planner/today-plan-client";
import type { TodayPlanItem, TodayPlanReadyModel } from "../lib/smart-planner/types";
const item=(id:string,title:string,position:number,fixed=false):TodayPlanItem=>({
 id,title,position,sourceType:"task",sourceKey:id,sourceId:null,chapterId:null,subjectId:null,revisionNumber:null,testNumber:null,itemKind:"task",estimatedMinutes:30,priorityScore:50,reasonCode:"task_due_today",reasonText:"Sample",status:"planned",scheduledFor:"2026-12-27",scheduledAt:fixed?"2026-12-27T10:00:00Z":null,manualOverride:false,manualNote:null,completedAt:null,subjectTitle:"General",chapterTitle:null,overdueDays:0,scheduleState:fixed?"fixed":"planned"
});
const model:TodayPlanReadyModel={mode:"ready",viewerName:"Student",planDate:"2026-12-27",timezone:"Asia/Kolkata",targetMinutes:90,plannedMinutes:90,generatedAt:"2026-12-27T09:00:00Z",preferredStudyDay:true,dueRevisionCount:0,overdueRevisionCount:0,items:[item("a","Accounting",0),item("fixed","Fixed time task",1,true),item("b","Law",2)],warnings:[],weakSubjects:[],forecast:{id:null,attemptKey:"sample",attemptLabel:"Sample attempt",attemptAnchorDate:null,dateSource:"unavailable",totalChapters:10,completedChapters:1,remainingChapters:9,completionPercent:10,observedChaptersPerWeek:1,requiredChaptersPerWeek:2,projectedCompletionDate:null,targetCompletionDate:null,status:"on_track",explanation:"Sample",capturedAt:null}};
const meta={title:"Planner/Today organiser",component:TodayPlanClient,args:{model},parameters:{nextjs:{navigation:{pathname:"/planner/today"}}}} satisfies Meta<typeof TodayPlanClient>;
export default meta;
export const Keyboard:StoryObj<typeof meta>={
 play:async({canvasElement})=>{
  const canvas=within(canvasElement);
  await userEvent.click(canvas.getByRole("button",{name:"Organise"}));
  const order=()=>Array.from(canvasElement.querySelectorAll(".today-plan-timeline h3")).map(node=>node.textContent);
  await expect(canvas.queryByRole("button",{name:"Reorder Fixed time task"})).not.toBeInTheDocument();
  const handle=canvas.getByRole("button",{name:"Reorder Accounting"});
  handle.focus();
  await userEvent.keyboard("[Space]");
  await waitFor(()=>expect(handle).toHaveAttribute("aria-pressed","true"));
  await userEvent.keyboard("{ArrowDown}");
  await userEvent.keyboard("[Space]");
  await waitFor(()=>expect(order()).toEqual(["Law","Fixed time task","Accounting"]));
  await userEvent.click(canvas.getByRole("button",{name:"Undo move"}));
  await expect(order()).toEqual(["Accounting","Fixed time task","Law"]);
 }
};
