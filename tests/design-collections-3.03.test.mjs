import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
const read = p => readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("central card follows composable slots and one legacy alias",()=>{
  const src=read("components/ui/card.tsx");
  for (const slot of ["card","card-header","card-title","card-description","card-content","card-footer","card-action","card-section"]) assert.ok(src.includes('data-slot="'+slot+'"'),slot);
  assert.match(src,/CardBody = CardContent/);
});
test("native data table uses exactly one row tree and a named adaptive container",()=>{
  const src=read("components/ui/data-view.tsx"),css=read("app/styles/components.css"),tokens=read("app/styles/tokens.css");
  const width=tokens.match(/--responsive-container-data-table:\s*(\d+)px/)[1];
  assert.equal((src.match(/rows\.map\(/g)||[]).length,1);
  for(const el of ["table","thead","tbody","tr","th","td","caption"]) assert.ok(src.includes("<"+el),el);
  assert.match(src,/aria-hidden="true"/);
  assert.ok(css.includes("@container data-view (width < "+width+"px)"));
  assert.doesNotMatch(css,/\.ui-data-cards\b/);
  assert.match(src,/scope === "row" \? "rowheader"/);
  assert.match(src,/tabIndex=\{layout === "scroll" \? 0/);
});
test("lists and intrinsic grids extend the canonical primitives",()=>{
  const src=read("components/ui/data-view.tsx"),grid=read("components/ui/layout.tsx");
  assert.match(src,/ordered \? "ol" : "ul"/);
  assert.match(src,/cva\("ui-data-list__item"/);
  assert.match(grid,/flow === "fill" \? "auto-fill" : "auto-fit"/);
});
test("application records and specialist matrices consume shared tables",()=>{
  const paths=[
    "app/(student)/billing/page.tsx","app/(admin)/admin/users/page.tsx","app/(admin)/admin/users/[userId]/subscription-access/page.tsx",
    "app/(admin)/admin/billing/page.tsx","app/(admin)/admin/plans/page.tsx","app/(student)/analytics/preview/page.tsx",
    "components/billing/pricing-client.tsx","components/resources/academic-catalogue.tsx","components/resources/academic-weightage.tsx",
    "components/resources/curated-resource-admin.tsx","components/resources/question-upload-review.tsx",
    "components/notes/note-benchmark.tsx","components/practice/insights.tsx","components/study-buddy/study-buddy-comparison.tsx","components/tests/pyq-intelligence.tsx"
  ];
  for(const path of paths){const src=read(path);assert.match(src,/<Table label=/,path);assert.doesNotMatch(src,/<table\b/,path);}
  const exam=read("components/tests/exam-result.tsx");
  assert.match(exam,/<Table label="Question-wise marks"/);
  assert.match(exam,/case 'table':[\s\S]*?<table>/); // authored rich text remains a document, not an application data grid.
});
test("permanent collection governance and upstream license are present",()=>{
  for(const file of ["AGENTS.md","DESIGN.md"]) assert.ok(read(file).includes("docs/design/COLLECTIONS.md"));
  assert.match(read("public/licenses/mantine-MIT.txt"),/MIT License/i);
  assert.match(read("docs/design/COLLECTIONS.md"),/Shadcn UI registry/);
});

test("new application table implementations cannot bypass the shared collection system",()=>{
  // Only native rendering of domain-authored document content, editor data,
  // exports and the canonical primitive is exempt. Count prevents silently
  // adding a second ordinary data table to any exempt file.
  const exemptions = new Map([
    ["components/ui/data-view.tsx",1],
    ["components/progress/progress-tracker.tsx",1],
    ["components/notes/object-inline-tools.tsx",1],
    ["components/notes/object-inspector.tsx",1],
    ["components/questions/blocks.tsx",1],
    ["components/questions/structured-question.tsx",1],
    ["components/tests/exam-result.tsx",1],
  ]);
  const walk=dir=>readdirSync(new URL("../"+dir+"/",import.meta.url),{withFileTypes:true}).flatMap(entry=>{
    const path=dir+"/"+entry.name;
    return entry.isDirectory()?walk(path):[path];
  });
  for(const path of [...walk("app"),...walk("components")].filter(path=>path.endsWith(".tsx"))){
    const count=(read(path).match(/<table(?=[\s>])/g)||[]).length;
    assert.ok(count <= (exemptions.get(path)??0),path+" must use shared Table/DataTable for application records");
  }
});
