import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {build} from "esbuild";

const source = await build({entryPoints:["lib/notes/default-editor.ts"],bundle:true,write:false,platform:"node",format:"esm"});
const {defaultNotesHref,hasLinkedNoteContext} = await import("data:text/javascript;base64,"+Buffer.from(source.outputFiles[0].text).toString("base64"));
const read = (file) => readFileSync(file,"utf8");

test("Notes opens the current editor directly without a second launcher", () => {
  assert.equal(defaultNotesHref(), "/notes-2/app/");
  assert.equal(defaultNotesHref({notebook:"a b&c"}), "/notes-2/app/?notebook=a+b%26c");
  assert.match(read("app/(student)/notes/page.tsx"), /<NotesV2Workspace source=\{defaultNotesHref\(params\)\}/);
  assert.match(read("app/(student)/notes/new/page.tsx"), /redirect\(notesWorkspaceHref\(params\)\)/);
  assert.match(read("next.config.ts"), /source: "\/notes-2", destination: "\/notes"/);
  assert.match(read("components/resources/workspace-browser.tsx"), /href="\/notes">Create note<\/Link>/);
  assert.doesNotMatch(read("components/resources/workspace-browser.tsx"), />Notes 2\.0<\/a>/);
});

test("linked notes and saved server-side records keep the original compatible workflow", () => {
  for (const params of [{subjectId:"s"},{chapterId:"c"},{draft:"id"}]) assert.equal(hasLinkedNoteContext(params), true);
  for (const params of [{},{subjectId:"",chapterId:""},{notebook:"id"}]) assert.equal(hasLinkedNoteContext(params), false);
  assert.match(read("app/(student)/notes/page.tsx"), /getCommunityNoteDraftForViewer\(text\('communityMessageId'\)\)/);
  assert.match(read("app/(student)/notes/[id]/page.tsx"), /getNoteDetailModel\(id\)/);
});
