import type { ProgressChapter, ProgressState } from "./types";
export function rollupStageState(parent:ProgressState,children:ProgressState[]):ProgressState;
export function rollupChapterStates(parents:ProgressChapter[],units:ProgressChapter[]):ProgressChapter[];
