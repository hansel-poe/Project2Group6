import React, { useState, useEffect } from "react";

function parseWarningLine(warning) {
  const match = warning.match(/at line (\d+)$/);
  return match ? parseInt(match[1], 10) : null;
}

function parseSyntaxErrorLine(msg) {
  const match = msg.match(/\((\d+):\d+\)/);
  return match ? parseInt(match[1], 10) : null;
}

export default function ResultsPanel({
  errors,
  warnings,
  syntaxError,
  ok,
  onJumpToLine,
  onCauseSelect,
}) {
  const [expandedIdx, setExpandedIdx] = useState(null);

  // Reset expanded state when errors change
  useEffect(() => {
    setExpandedIdx(null);
  }, [errors]);

  const handleErrorClick = (err, idx) => {
    const hasCauses = err.causes && err.causes.length > 0;
    if (hasCauses) {
      // Accordion: only toggle, no highlighting
      setExpandedIdx(expandedIdx === idx ? null : idx);
    } else {
      // No accordion: flash the editor line
      if (onJumpToLine && err.line) onJumpToLine(err.line);
    }
  };

  if (ok && !syntaxError && errors.length === 0 && warnings.length === 0) {
    return (
      <div className="results-panel">
        <div className="result-ok">No errors or warnings</div>
      </div>
    );
  }

  return (
    <div className="results-panel">
      {syntaxError &&
        (syntaxError.errors || []).map((msg, i) => {
          const line = parseSyntaxErrorLine(msg);
          return (
            <div
              key={`syn-${i}`}
              className="result-error"
              onClick={() => { if (line && onJumpToLine) onJumpToLine(line); }}
            >
              Syntax Error: {msg}
            </div>
          );
        })}

      {errors.map((err, i) => (
        <div key={`err-${i}`}>
          <div
            className="result-error"
            onClick={() => handleErrorClick(err, i)}
          >
            {err.causes && err.causes.length > 0 && (
              <span className="error-toggle">
                {expandedIdx === i ? "\u25BC" : "\u25B6"}
              </span>
            )}
            Line {err.line}: {err.message}
          </div>
          {expandedIdx === i && err.causes && err.causes.length > 0 && (
            <div className="error-trace">
              <div className="error-trace-title">Root cause:</div>
              {err.causes.map((cause, ci) => (
                <button
                  key={ci}
                  className="error-trace-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onCauseSelect) onCauseSelect(cause);
                  }}
                >
                  <span className="trace-var">{cause.varName}</span> was set to{" "}
                  <span className="trace-type">{cause.type}</span>{" "}
                  <span className="trace-line">at line {cause.line}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      ))}

      {warnings.map((warn, i) => {
        const line = parseWarningLine(warn);
        return (
          <div
            key={`warn-${i}`}
            className="result-warning"
            onClick={() => { if (line && onJumpToLine) onJumpToLine(line); }}
          >
            {warn}
          </div>
        );
      })}
    </div>
  );
}
