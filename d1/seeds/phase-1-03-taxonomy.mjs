import { readFileSync } from "node:fs";
import { validateTaxonomy } from "../../docs/phase-01-backend/taxonomy/validate.mjs";

const read = name => JSON.parse(readFileSync(
  new URL("../../docs/phase-01-backend/taxonomy/" + name + ".json", import.meta.url), "utf8",
));

// Run the statements as one transaction (or a D1 batch). Do not change
// legacy identities. A published seed revision can be reapplied safely.
export function taxonomySeed() {
  const taxonomy = read("academic-taxonomy");
  const definitions = read("source-types");
  const attempts = read("attempts");
  const { byId } = validateTaxonomy(taxonomy, definitions, attempts);
  const rank = kind => ("|" + taxonomy.hierarchy.join("|") + "|").indexOf("|" + kind + "|") + 1;
  const revision = taxonomy.syllabus.versionId;
  const statements = [];
  const add = (sql, ...params) => statements.push({ sql, params });
  for (const node of taxonomy.nodes) {
    add("INSERT INTO cp_taxonomy_nodes(id,kind) VALUES(?,?) ON CONFLICT(id) DO NOTHING",node.id,node.kind);
  }
  add("INSERT INTO cp_taxonomy_revisions(id,scheme_node_id,source_url) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING",
    revision,taxonomy.schemeId,taxonomy.sources["icai-scheme"]);
  for (const node of taxonomy.nodes) {
    add(`INSERT INTO cp_taxonomy_memberships(revision_id,node_id,kind_rank,parent_id,parent_rank,label,ordinal,official_designation,
      official_subdivision,source_url,official_paper_number)
      SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cp_taxonomy_revisions WHERE id=? AND state='draft')
      ON CONFLICT(revision_id,node_id) DO NOTHING`,
    revision,node.id,rank(node.kind),node.parentId,node.parentId ? rank(byId.get(node.parentId).kind) : null,node.label,node.order,
    node.officialDesignation??null,node.officialSubdivision??null,taxonomy.sources[node.sourceId]??null,node.officialNumber??null,revision);
  }
  const aliases = [
    ...taxonomy.aliases,
    ...taxonomy.nodes.flatMap(node => (node.aliases??[]).map(value => ({nodeId:node.id,value}))),
  ];
  for (const alias of aliases) {
    add(`INSERT INTO cp_taxonomy_aliases(revision_id,node_id,alias)
      SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM cp_taxonomy_revisions WHERE id=? AND state='draft')
      ON CONFLICT(revision_id,node_id,alias) DO NOTHING`,revision,alias.nodeId,alias.value,revision);
  }
  for (const a of attempts.attempts) {
    add(`INSERT INTO cp_attempt_keys(id,scheme_node_id,attempt_key,label,evidence_status,source_url,material_revision_id)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING`,
    a.key,attempts.schemeId,a.id,a.label,a.status,attempts.sources[a.evidence],a.syllabusVersionId);
  }
  for (const type of definitions.types) {
    add("INSERT INTO cp_source_types VALUES(?,?,?,?) ON CONFLICT(code) DO NOTHING",
      type.code,type.label,Number(type.requiresAttempt),Number(definitions.series.permittedFor.includes(type.code)));
  }
  add("UPDATE cp_taxonomy_revisions SET state='published' WHERE id=? AND state='draft'",revision);
  return statements;
}
