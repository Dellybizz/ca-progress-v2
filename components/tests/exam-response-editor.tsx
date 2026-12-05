"use client";

import { useEffect, useRef } from "react";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import { examNoteExtensions } from "@/lib/notes/editor-extensions";
import { encodeExamDocument, examDocument } from "@/lib/tests/exam-response.mjs";
import styles from "./exam-integrity.module.css";

type ResponseProps = {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  label: string;
};

function responseContent(value: string): JSONContent {
  try {
    const document = examDocument(value);
    if (document) return document;
  } catch {
    // Keep malformed historical responses available as literal text.
  }
  return {
    type: "doc",
    content: value.split(/\r\n?|\n/).map(text => ({
      type: "paragraph",
      content: text ? [{ type: "text", text }] : [],
    })),
  };
}

function hasFormatting(node: JSONContent): boolean {
  return !["doc", "paragraph", "text", "hardBreak"].includes(node.type ?? "")
    || Boolean(node.marks?.length || node.content?.some(hasFormatting));
}

function AnswerField({ value, onChange, disabled, label, content, legacy }: ResponseProps & {
  content: JSONContent;
  legacy: boolean;
}) {
  const lastValue = useRef(value);
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    extensions: examNoteExtensions(!legacy),
    enableInputRules: false,
    enablePasteRules: false,
    editable: !disabled,
    content,
    editorProps: {
      attributes: {
        "aria-label": label,
        "role": "textbox",
        "aria-multiline": "true",
        "data-placeholder": "Type your answer here",
      },
      handleKeyDown: (_view, event) => {
        if (!(event.metaKey || event.ctrlKey) || !/^[biu]$/i.test(event.key)) return false;
        event.preventDefault();
        return true;
      },
    },
    onUpdate: ({ editor }) => {
      const document = editor.getJSON();
      const empty = editor.isEmpty || (!legacy && !editor.getText().trim());
      const value = empty ? "" : encodeExamDocument(document);
      lastValue.current = value;
      onChange(value);
    },
  });

  useEffect(() => {
    editor?.setEditable(!disabled, false);
    editor?.view.dom.setAttribute("aria-readonly", String(disabled));
  }, [editor, disabled]);

  useEffect(() => {
    if (!editor || value === lastValue.current) return;
    lastValue.current = value;
    editor.commands.setContent(content, { emitUpdate: false });
  }, [editor, value, content]);

  return editor ? <EditorContent editor={editor} /> : <p role="status">Loading answer field.</p>;
}

export function ExamResponseEditor(props: ResponseProps & { initiallyOpen?: boolean }) {
  const content = responseContent(props.value);
  const legacy = hasFormatting(content);
  const hasAnswer = Boolean(props.value.trim());

  return (
    <details className={styles.editor} open={props.initiallyOpen}>
      <summary>
        <span>{props.label}</span>
        <small>{props.disabled ? (hasAnswer ? "Read only" : "No response") : (hasAnswer ? "Draft" : "Write answer")}</small>
      </summary>
      <AnswerField key={legacy ? "historical" : "plain"} {...props} content={content} legacy={legacy} />
    </details>
  );
}
