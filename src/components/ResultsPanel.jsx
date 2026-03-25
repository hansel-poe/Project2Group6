import React from "react";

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
}) {
  const handleClick = (line) => {
    if (line && onJumpToLine) onJumpToLine(line);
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
              onClick={() => handleClick(line)}
            >
              Syntax Error: {msg}
            </div>
          );
        })}

      {errors.map((err, i) => (
        <div
          key={`err-${i}`}
          className="result-error"
          onClick={() => handleClick(err.line)}
        >
          Line {err.line}: {err.message}
        </div>
      ))}

      {warnings.map((warn, i) => {
        const line = parseWarningLine(warn);
        return (
          <div
            key={`warn-${i}`}
            className="result-warning"
            onClick={() => handleClick(line)}
          >
            {warn}
          </div>
        );
      })}
    </div>
  );
}
