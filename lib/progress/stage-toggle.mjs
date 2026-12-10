const fields={completed:"completed_at",revision_1:"revision_1_at",revision_2:"revision_2_at",test_1:"test_1_at",test_2:"test_2_at"};
const dependents={completed:["revision_1","revision_2","test_1","test_2"],revision_1:["revision_2"],revision_2:[],test_1:["test_2"],test_2:[]};
export function dependentStages(state,stage){return (dependents[stage]??[]).filter(key=>Boolean(state[fields[key]]));}
export function applyStageToggle(state,stage,enabled,at){const next={...state,[fields[stage]]:enabled?at:null};if(!enabled)for(const key of dependentStages(state,stage))next[fields[key]]=null;return next;}
