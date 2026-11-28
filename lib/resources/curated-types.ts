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
};
