export const resourceLevels = ['foundation', 'intermediate', 'final'] as const;
export const resourceCategories = {
  pyq: 'Previous Year Papers',
  mtp: 'Mock Test Papers',
  rtp: 'Revision Test Papers',
  study: 'Study Material',
  mcq: 'MCQ Booklets',
  amendments: 'Amendments',
  notes: 'Revision Notes',
  reference: 'Reference Material',
} as const;
export type CuratedResource = {
  id: string;
  level: typeof resourceLevels[number];
  title: string;
  subject: string;
  group_label: string;
  chapter: string;
  year: number;
  session: string;
  category: keyof typeof resourceCategories;
  scheme: string;
  applicability: string;
  has_answer: number;
  source_url?: string | null;
  correction_id?: string | null;
};

export const coverageStatuses = {
  missing: 'Missing', awaiting_verification: 'Awaiting verification',
  never_issued: 'Never issued', not_applicable: 'Not applicable',
} as const;
export type CoverageStatus = keyof typeof coverageStatuses;
export type ArchiveCoverage = Pick<CuratedResource, 'level' | 'subject' | 'year' | 'session' | 'category' | 'scheme'> & {
  kind: 'paper' | 'answer'; status: CoverageStatus;
};
export type CuratedRevision = {resource_id: string; version: string; state: string; title: string; has_answer: number};

