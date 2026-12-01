export function check(condition, message) {
  if (!condition) throw new Error(message);
}

export function validateTaxonomy(taxonomy, definitions, attempts) {
  const { hierarchy, nodes, sources } = taxonomy;
  const byId = new Map(nodes.map(node => [node.id, node]));
  check(byId.size === nodes.length, 'Duplicate node ID');
  check(new Set(hierarchy).size === hierarchy.length, 'Duplicate hierarchy type');
  const siblings = new Set();
  for (const node of nodes) {
    check(/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/.test(node.id), 'Invalid node ID');
    check(node.label?.trim() && hierarchy.includes(node.kind), 'Missing label or kind');
    check(Number.isInteger(node.order) && node.order > 0, 'Invalid display order');
    const key = JSON.stringify([node.parentId, node.kind, node.order]);
    check(!siblings.has(key), 'Duplicate sibling order');
    siblings.add(key);
    if (node.parentId === null) check(node.kind === 'course', 'Invalid root');
    else {
      const parent = byId.get(node.parentId);
      check(parent && hierarchy.indexOf(parent.kind) < hierarchy.indexOf(node.kind), 'Invalid parent or cycle');
    }
    if (node.sourceId) check(sources[node.sourceId]?.startsWith('https://www.icai.org/') || sources[node.sourceId]?.startsWith('https://kb.icai.org/'), 'Missing ICAI provenance');
    if (['chapter','unit','topic','concept'].includes(node.kind)) check(node.sourceId, 'Unsourced academic label');
  }
  check(byId.get(taxonomy.schemeId)?.kind === 'scheme', 'Invalid scheme');
  const paperNodes = nodes.filter(node => node.kind === 'paper');
  check(paperNodes.length === 6, 'Expected six papers');
  const codes = ['AA','LAW','TAX','COST','AUDIT','FMSM'];
  for (const paper of paperNodes) {
    check(codes[paper.officialNumber - 1] === paper.code, 'Invalid paper mapping');
    check(byId.get(paper.parentId).order === (paper.officialNumber <= 3 ? 1 : 2), 'Invalid paper group');
  }
  check(new Set(paperNodes.map(p => p.officialNumber)).size === 6, 'Duplicate paper');
  for (const entry of taxonomy.aliases) check(byId.has(entry.nodeId) && entry.value.trim(), 'Invalid alias');
  const types = definitions.types.map(x => x.code);
  check(types.join(',') === 'PYQ,RTP,MTP,SA,SM,CSB,SU,CPQ', 'Invalid source set');
  check(attempts.schemeId === taxonomy.schemeId, 'Attempt scheme mismatch');
  const attemptIds = new Set();
  for (const a of attempts.attempts) {
    check(/^\d{4}-(0[1-9]|1[0-2])$/.test(a.id) && !attemptIds.has(a.id), 'Invalid or duplicate attempt');
    check(a.id === String(a.year) + '-' + String(a.month).padStart(2,'0'), 'Attempt date mismatch');
    check(a.key === attempts.schemeId + ':' + a.id && attempts.sources[a.evidence], 'Invalid attempt provenance');
    check(a.syllabusVersionId === null || a.syllabusVersionId === taxonomy.syllabus.versionId, 'Unknown syllabus revision');
    attemptIds.add(a.id);
  }
  check(taxonomy.syllabus.verifiedStudyMaterialAttemptIds.every(id => attempts.attempts.some(a => a.id === id && a.syllabusVersionId === taxonomy.syllabus.versionId)), 'Missing study-material mapping');
  return { byId, attemptIds };
}

export function validateQuestionTopics(topicIds, primaryTopicId, conceptIds, byId) {
  check(Array.isArray(topicIds) && new Set(topicIds).size === topicIds.length, 'Invalid topic set');
  check(Array.isArray(conceptIds) && new Set(conceptIds).size === conceptIds.length, 'Invalid concept set');
  check(topicIds.every(id => ['topic','subtopic'].includes(byId.get(id)?.kind)), 'Unknown topic');
  check(conceptIds.every(id => byId.get(id)?.kind === 'concept'), 'Unknown concept');
  check(topicIds.length ? topicIds.includes(primaryTopicId) : primaryTopicId === null, 'Primary topic must be among linked topics');
}

export function validateSource(record, definitions, attemptIds) {
  const type = definitions.types.find(x => x.code === record.type);
  check(type, 'Unknown source type');
  check(typeof record.sourceDesignation === 'string' && record.sourceDesignation.trim(), 'Original designation required');
  check(!type.requiresAttempt || !!record.attemptId, 'Attempt required');
  check(record.attemptId === null || attemptIds.has(record.attemptId), 'Unknown attempt');
  if (type.requiresAttempt) check(Number.isInteger(record.paperNumber) && record.paperNumber >= 1 && record.paperNumber <= 6, 'Official paper number required');
  check(record.seriesNumber === null || (definitions.series.permittedFor.includes(type.code) && Number.isSafeInteger(record.seriesNumber) && record.seriesNumber > 0), 'Invalid series number');
  check(record.seriesStatus === 'verified' || record.seriesStatus === 'not-stated' || record.seriesStatus === 'pending', 'Unknown series status');
  if (type.code === 'MTP' && record.seriesStatus === 'verified') check(record.seriesNumber !== null, 'Verified MTP series needs a number');
  if (record.seriesStatus !== 'verified') check(record.seriesNumber === null, 'Unverified series cannot be assigned');
}
