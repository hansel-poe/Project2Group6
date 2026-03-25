import React from "react";
import { colorForType } from "../lib/flowGraphBuilder.js";

export default function VariableSelector({
  variables,
  selected,
  onSelect,
  typeFlows,
}) {
  if (variables.length === 0) {
    return (
      <div className="variable-selector">
        <span className="no-vars">No tracked variables</span>
      </div>
    );
  }

  return (
    <div className="variable-selector">
      <span className="var-label">Global Variables</span>
      <div className="var-pills">
        {variables.map((v) => {
          const flows = typeFlows?.[v];
          const lastType = flows?.[flows.length - 1]?.type || "any";
          const isSelected = v === selected;
          return (
            <button
              key={v}
              className={`var-pill${isSelected ? " var-pill--selected" : ""}`}
              onClick={() => onSelect(v)}
              style={{
                borderColor: isSelected ? colorForType(lastType) : undefined,
              }}
            >
              <span
                className="var-pill-dot"
                style={{ background: colorForType(lastType) }}
              />
              <span className="var-pill-name">{v}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
