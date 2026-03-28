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
  const [activeErrorTrace, setActiveErrorTrace] = useState(null);
  const editorRef = useRef(null);
  const monacoRef = useRef(null);
  const flashTimerRef = useRef(null);
  const flashDecorRef = useRef([]);
  const graphFlashTimerRef = useRef(null);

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
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !line) return;

    editor.revealLineInCenter(line);
    editor.setPosition({ lineNumber: line, column: 1 });
    editor.focus();

    // Flash-highlight the line for 1 second
    if (monaco) {
      // Clear any existing flash
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      flashDecorRef.current = editor.deltaDecorations(flashDecorRef.current, [{
        range: new monaco.Range(line, 1, line, 1),
        options: { isWholeLine: true, className: "flash-line-highlight" },
      }]);
      flashTimerRef.current = setTimeout(() => {
        flashDecorRef.current = editor.deltaDecorations(flashDecorRef.current, []);
      }, 1000);
    }
  };

  const handleCauseSelect = (cause) => {
    handleJumpToLine(cause.line);
    if (graphFlashTimerRef.current) clearTimeout(graphFlashTimerRef.current);
    setActiveErrorTrace([cause]);
    if (cause.varName && typeFlows[cause.varName]) setSelectedVar(cause.varName);
    graphFlashTimerRef.current = setTimeout(() => {
      setActiveErrorTrace(null);
    }, 1000);
  };

  // Clear trace when code changes
  useEffect(() => {
    setActiveErrorTrace(null);
    if (graphFlashTimerRef.current) clearTimeout(graphFlashTimerRef.current);
  }, [code]);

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
            monacoRef={monacoRef}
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
              highlightedCauses={activeErrorTrace}
              onJumpToLine={handleJumpToLine}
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
          onCauseSelect={handleCauseSelect}
        />
      </footer>
    </div>
  );
}
