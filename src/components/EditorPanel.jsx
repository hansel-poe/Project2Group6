import React, { useRef, useCallback } from "react";
import Editor from "@monaco-editor/react";

function parseWarningLine(warning) {
  const match = warning.match(/at line (\d+)$/);
  return match ? parseInt(match[1], 10) : null;
}

function parseSyntaxErrorLine(msg) {
  const match = msg.match(/\((\d+):\d+\)/);
  return match ? parseInt(match[1], 10) : null;
}

export default function EditorPanel({
  code,
  onChange,
  errors,
  warnings,
  syntaxError,
  editorRef,
  monacoRef: externalMonacoRef,
}) {
  const monacoRef = useRef(null);

  const updateMarkers = useCallback(
    (editor, monaco) => {
      const model = editor.getModel();
      if (!model) return;

      const markers = [];

      if (syntaxError) {
        for (const msg of syntaxError.errors || []) {
          const line = parseSyntaxErrorLine(msg) || 1;
          markers.push({
            severity: monaco.MarkerSeverity.Error,
            message: msg,
            startLineNumber: line,
            startColumn: 1,
            endLineNumber: line,
            endColumn: 1000,
          });
        }
      }

      for (const err of errors) {
        markers.push({
          severity: monaco.MarkerSeverity.Error,
          message: err.message,
          startLineNumber: err.line || 1,
          startColumn: 1,
          endLineNumber: err.line || 1,
          endColumn: 1000,
        });
      }

      for (const warn of warnings) {
        const line = parseWarningLine(warn) || 1;
        markers.push({
          severity: monaco.MarkerSeverity.Warning,
          message: warn,
          startLineNumber: line,
          startColumn: 1,
          endLineNumber: line,
          endColumn: 1000,
        });
      }

      monaco.editor.setModelMarkers(model, "jstypechecker", markers);
    },
    [errors, warnings, syntaxError],
  );

  const handleMount = useCallback(
    (editor, monaco) => {
      editorRef.current = editor;
      monacoRef.current = monaco;
      if (externalMonacoRef) externalMonacoRef.current = monaco;
      updateMarkers(editor, monaco);
    },
    [editorRef, externalMonacoRef, updateMarkers],
  );

  React.useEffect(() => {
    if (editorRef.current && monacoRef.current) {
      updateMarkers(editorRef.current, monacoRef.current);
    }
  }, [updateMarkers, editorRef]);

  return (
    <div className="editor-panel">
      <Editor
        height="100%"
        defaultLanguage="javascript"
        theme="vs-dark"
        value={code}
        onChange={(value) => onChange(value || "")}
        onMount={handleMount}
        options={{
          minimap: { enabled: false },
          fontSize: 14,
          lineNumbers: "on",
          scrollBeyondLastLine: false,
          automaticLayout: true,
          tabSize: 2,
        }}
      />
    </div>
  );
}
