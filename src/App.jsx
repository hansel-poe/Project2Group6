import React, { useState, useRef, useEffect, useMemo } from "react";
import { useTypeChecker } from "./hooks/useTypeChecker.js";
import EditorPanel from "./components/EditorPanel.jsx";
import ResultsPanel from "./components/ResultsPanel.jsx";
import FlowGraph from "./components/FlowGraph.jsx";
import VariableSelector from "./components/VariableSelector.jsx";
import SnippetLoader from "./components/SnippetLoader.jsx";

const DEFAULT_CODE = `let x = 5;
let y = "hello";
let z = x + y;
`;

export default function App() {
  const [code, setCode] = useState(DEFAULT_CODE);
  const [selectedVar, setSelectedVar] = useState("");
  const editorRef = useRef(null);

  const { errors, warnings, typeFlows, ok, syntaxError } = useTypeChecker(code);

  const variables = useMemo(() => Object.keys(typeFlows), [typeFlows]);

  // Auto-select first variable when variables change
  useEffect(() => {
    if (variables.length > 0 && !variables.includes(selectedVar)) {
      setSelectedVar(variables[0]);
    } else if (variables.length === 0) {
      setSelectedVar("");
    }
  }, [variables, selectedVar]);

  const selectedFlows = useMemo(
    () => typeFlows[selectedVar] || [],
    [typeFlows, selectedVar],
  );

  const handleJumpToLine = (line) => {
    if (editorRef.current && line) {
      editorRef.current.revealLineInCenter(line);
      editorRef.current.setPosition({ lineNumber: line, column: 1 });
      editorRef.current.focus();
    }
  };

  return (
    <div className="app">
      <header className="toolbar">
        <div className="toolbar-left">
          <SnippetLoader onLoad={setCode} />
        </div>
        <h1 className="toolbar-title">JSTypeChecker</h1>
      </header>

      <main className="main-grid">
        <div className="panel-editor">
          <EditorPanel
            code={code}
            onChange={setCode}
            errors={errors}
            warnings={warnings}
            syntaxError={syntaxError}
            editorRef={editorRef}
          />
        </div>

        <div className="panel-flow">
          <div className="flow-header">
            <VariableSelector
              variables={variables}
              selected={selectedVar}
              onSelect={setSelectedVar}
              typeFlows={typeFlows}
            />
          </div>
          <div className="flow-body">
            <FlowGraph
              flows={selectedFlows}
              varName={selectedVar}
              code={code}
            />
          </div>
        </div>
      </main>

      <footer className="panel-results">
        <ResultsPanel
          errors={errors}
          warnings={warnings}
          syntaxError={syntaxError}
          ok={ok}
          onJumpToLine={handleJumpToLine}
        />
      </footer>
    </div>
  );
}
