/** Preserve catalogue order, with one section lookup per visible chapter. */
export function groupWorkspaceRows(rows, sectionTitle) {
  const subjects = new Map();
  for (const chapter of rows) {
    const subject = subjects.get(chapter.subjectId);
    if (subject) {
      subject.title = chapter.subjectTitle;
      subject.chapters.push(chapter);
    } else {
      subjects.set(chapter.subjectId, { title: chapter.subjectTitle, chapters: [chapter] });
    }
  }

  return Array.from(subjects.values(), ({ title, chapters }) => {
    const sections = new Map();
    for (const chapter of chapters) {
      const heading = sectionTitle(title, chapter.sectionKey);
      const section = sections.get(heading);
      if (section) section.chapters.push(chapter);
      else sections.set(heading, { title: heading, chapters: [chapter] });
    }
    return { title, sections: Array.from(sections.values()) };
  });
}
