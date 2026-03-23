import React from "react";

export default function VariableSelector({ variables, selected, onSelect }) {
  if (variables.length === 0) {
    return (
      <div className="variable-selector">
        <label>Variable: </label>
        <span className="no-vars">No tracked variables</span>
      </div>
    );
  }

  return (
    <div className="variable-selector">
      <label htmlFor="var-select">Global Variable: </label>
      <select
        id="var-select"
        value={selected}
        onChange={(e) => onSelect(e.target.value)}
      >
        {variables.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
    </div>
  );
}
