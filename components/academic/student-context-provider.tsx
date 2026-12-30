"use client";

import { createContext, useContext, useEffect } from "react";
import type { StudentContextContract } from "@/lib/academic/student-context";
import { photoPreviewCache } from "@/lib/resources/photo-preview-cache";
import { selectWordPreviewAccount } from "@/lib/resources/word-preview-cache";

const StudentContext = createContext<StudentContextContract | null>(null);

export function StudentContextProvider({ value, children, demo = false }: { value: StudentContextContract; children: React.ReactNode; demo?: boolean }) {
  const owner = value.mode === "guest" ? "" : value.userId || "";
  useEffect(() => {
    if (demo) return;
    photoPreviewCache.selectAccount(owner);
    selectWordPreviewAccount(owner);
    return () => {
      photoPreviewCache.selectAccount("");
      selectWordPreviewAccount("");
    };
  }, [owner, demo]);
  return <StudentContext.Provider value={value}>{children}</StudentContext.Provider>;
}

export function useStudentContext(optional?:false):StudentContextContract;
export function useStudentContext(optional:true):StudentContextContract|null;
export function useStudentContext(optional=false) {
  const value = useContext(StudentContext);
  if (!value&&!optional) throw new Error("useStudentContext must be used inside the student workspace.");
  return value;
}
