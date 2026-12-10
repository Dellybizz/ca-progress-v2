import type {ProgressState,ProgressStage} from "./types";
export function dependentStages(state:ProgressState,stage:ProgressStage):ProgressStage[];
export function applyStageToggle(state:ProgressState,stage:ProgressStage,enabled:boolean,at:string):ProgressState;
