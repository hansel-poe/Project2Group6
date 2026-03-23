import React from "react";
import { snippets } from "../data/snippets.js";

export default function SnippetLoader({ onLoad }) {
  return (
    <div className="snippet-loader">
      <select
        defaultValue=""
        onChange={(e) => {
          const idx = parseInt(e.target.value, 10);
          if (!isNaN(idx)) {
            onLoad(snippets[idx].code);
            e.target.value = "";
          }
        }}
      >
        <option value="" disabled>
          Load example...
        </option>
        {snippets.map((s, i) => (
          <option key={i} value={i}>
            {s.name}
          </option>
        ))}
      </select>
    </div>
  );
}
