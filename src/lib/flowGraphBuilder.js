const TYPE_COLORS = {
  number: "#4fc3f7",
  string: "#81c784",
  boolean: "#ce93d8",
  union: "#ffb74d",
  undefined: "#90a4ae",
  null: "#90a4ae",
  any: "#90a4ae",
  function: "#f48fb1",
  object: "#a1887f",
  array: "#4dd0e1",
};

export function colorForType(typeStr) {
  const lower = typeStr.toLowerCase();
  if (lower.includes("|")) return TYPE_COLORS.union;
  for (const [key, color] of Object.entries(TYPE_COLORS)) {
    if (lower.includes(key)) return color;
  }
  return "#90a4ae";
}

function describeEntry(codeLine, isFirst) {
  const trimmed = codeLine.trim();
  if (/^(let|const|var)\s/.test(trimmed)) return "declared";
  if (isFirst) return "initial value";
  return "reassigned";
}

function makeEdge(sourceId, targetId, label) {
  const edge = {
    id: `e-${sourceId}-${targetId}`,
    source: sourceId,
    target: targetId,
    animated: true,
    style: { stroke: "#555" },
  };
  if (label) {
    edge.label = label;
    edge.labelStyle = { fill: "#aaa", fontSize: 11, fontWeight: 600 };
    edge.labelBgStyle = { fill: "#1e1e1e", fillOpacity: 0.9 };
    edge.labelBgPadding = [6, 3];
    edge.labelBgBorderRadius = 4;
  }
  return edge;
}

/**
 * Build React Flow nodes/edges from type flow entries.
 */
export function buildFlowGraph(
  flows,
  varName,
  code,
  expandedLoops = new Set(),
) {
  if (!flows || flows.length === 0) return { nodes: [], edges: [] };

  const codeLines = code.split("\n");
  const nodes = [];
  const edges = [];
  let y = 0;
  let prevNodeId = null;
  let nodeIndex = 0;

  function addEdge(fromId, toId, label) {
    if (fromId) edges.push(makeEdge(fromId, toId, label));
  }

  function makeFlowNode(id, entry, x, yPos, isInLoop, isFirst) {
    const codeLine = codeLines[entry.line - 1]?.trim() || "";
    return {
      id,
      type: "flowNode",
      position: { x, y: yPos },
      data: {
        line: entry.line,
        type: entry.type,
        codeLine,
        varName,
        description: describeEntry(codeLine, isFirst),
        inLoop: isInLoop,
      },
    };
  }

  function makeMergeNode(id, entry, x, yPos) {
    return {
      id,
      type: "mergeNode",
      position: { x, y: yPos },
      data: {
        line: entry.line,
        type: entry.type,
        branches: entry.branches || [],
        varName,
      },
    };
  }

  let i = 0;
  while (i < flows.length) {
    const entry = flows[i];
    if (entry.loopLine != null) {
      const loopLine = entry.loopLine;
      const loopEntries = [];
      while (i < flows.length && flows[i].loopLine === loopLine) {
        loopEntries.push(flows[i]);
        i++;
      }

      const isExpanded = expandedLoops.has(loopLine);
      const loopCode =
        codeLines[loopLine - 1]?.trim() || `Loop at line ${loopLine}`;
      const loopLabel =
        loopCode.length > 40 ? loopCode.slice(0, 37) + "..." : loopCode;
      const firstType = loopEntries[0].type;
      const lastType = loopEntries[loopEntries.length - 1].type;
      const typeChanged = firstType !== lastType;

      if (!isExpanded) {
        const nodeId = `loop-${loopLine}`;
        nodes.push({
          id: nodeId,
          type: "loopNode",
          position: { x: 0, y },
          data: {
            loopLine,
            loopLabel,
            varName,
            firstType,
            lastType,
            typeChanged,
            entryCount: loopEntries.length,
            collapsed: true,
          },
        });
        addEdge(prevNodeId, nodeId);
        prevNodeId = nodeId;
        y += 140;
      } else {
        const headerId = `loop-header-${loopLine}`;
        nodes.push({
          id: headerId,
          type: "loopNode",
          position: { x: 0, y },
          data: {
            loopLine,
            loopLabel,
            varName,
            firstType,
            lastType,
            typeChanged,
            entryCount: loopEntries.length,
            collapsed: false,
          },
        });
        addEdge(prevNodeId, headerId);
        prevNodeId = headerId;
        y += 120;

        for (let j = 0; j < loopEntries.length; j++) {
          const le = loopEntries[j];
          const nodeId = `loop-${loopLine}-entry-${j}`;
          if (le.context === "merge") {
            nodes.push(makeMergeNode(nodeId, le, 40, y));
            addEdge(prevNodeId, nodeId);
            prevNodeId = nodeId;
            y += 120 + (le.branches || []).length * 30;
          } else {
            nodes.push(makeFlowNode(nodeId, le, 40, y, true, false));
            addEdge(prevNodeId, nodeId);
            prevNodeId = nodeId;
            y += 100;
          }
        }
      }
      continue;
    }

    // ── Branch fork (entries with branch tag, not inside a loop) ─────
    //    Handles simple if/else AND else-if chains (which have different
    //    branchLine values across the chain).
    if (entry.branch != null) {
      const firstBranchLine = entry.branchLine;

      // Collect ALL consecutive branch-tagged entries across the chain.
      // Group by unique branch identity (branchLine + branch type).
      const branchColumns = [];
      const columnMap = new Map();

      while (
        i < flows.length &&
        flows[i].branch != null &&
        flows[i].loopLine == null
      ) {
        const f = flows[i];
        const key = `${f.branchLine}-${f.branch}`;
        if (!columnMap.has(key)) {
          const col = {
            entries: [],
            branchLine: f.branchLine,
            branch: f.branch,
          };
          columnMap.set(key, col);
          branchColumns.push(col);
        }
        columnMap.get(key).entries.push(f);
        i++;
      }

      // Consume any merge entries that follow (inner merges + outer merge).
      // The last merge is the outermost one.
      let outerMerge = null;
      while (
        i < flows.length &&
        flows[i].context === "merge" &&
        flows[i].loopLine == null
      ) {
        outerMerge = flows[i];
        i++;
      }

      if (branchColumns.length >= 2) {
        // ── Multi-column fork layout ────────────────────────────────
        const colCount = branchColumns.length;
        const colSpacing = 220;
        const totalWidth = (colCount - 1) * colSpacing;
        const startX = -totalWidth / 2;
        const forkY = y;
        const lastNodeIds = [];
        let maxY = forkY;

        for (let g = 0; g < colCount; g++) {
          const col = branchColumns[g];
          const colX = startX + g * colSpacing;
          let colY = forkY;
          let lastId = null;

          // Derive edge label from source code
          const condLine = codeLines[col.branchLine - 1]?.trim() || "";
          let edgeLabel;
          if (g === colCount - 1 && col.branch === "if-else") {
            edgeLabel = "else";
          } else {
            const condMatch = condLine.match(/if\s*\((.+?)\)\s*\{?\s*$/);
            edgeLabel = condMatch
              ? condMatch[1]
              : g === 0
                ? "if true"
                : "else if";
          }

          for (let j = 0; j < col.entries.length; j++) {
            const nodeId = `branch-${firstBranchLine}-g${g}-${j}`;
            nodes.push(
              makeFlowNode(nodeId, col.entries[j], colX, colY, false, false),
            );
            if (j === 0) addEdge(prevNodeId, nodeId, edgeLabel);
            else addEdge(lastId, nodeId);
            lastId = nodeId;
            colY += 100;
          }

          lastNodeIds.push(lastId);
          maxY = Math.max(maxY, colY);
        }

        y = maxY + 20;

        if (outerMerge) {
          // Build branches list from the actual fork columns so the merge
          // node shows all N branches, not just the 2-way if/else split.
          const mergeBranches = branchColumns.map((col, idx) => {
            const lastEntry = col.entries[col.entries.length - 1];
            const condLine = codeLines[col.branchLine - 1]?.trim() || "";
            let label;
            if (idx === branchColumns.length - 1 && col.branch === "if-else") {
              label = "else";
            } else {
              const condMatch = condLine.match(/if\s*\((.+?)\)\s*\{?\s*$/);
              label = condMatch ? condMatch[1] : `branch ${idx + 1}`;
            }
            return { label, type: lastEntry.type };
          });

          const mergeId = `merge-${firstBranchLine}`;
          nodes.push({
            id: mergeId,
            type: "mergeNode",
            position: { x: 0, y },
            data: {
              line: outerMerge.line,
              type: outerMerge.type,
              branches: mergeBranches,
              varName,
            },
          });
          for (const lid of lastNodeIds) addEdge(lid, mergeId);
          prevNodeId = mergeId;
          y += 120 + mergeBranches.length * 30;
        } else {
          prevNodeId = lastNodeIds[lastNodeIds.length - 1];
        }
      } else {
        // ── Single branch — linear layout ───────────────────────────
        const entries = branchColumns[0]?.entries || [];
        for (let j = 0; j < entries.length; j++) {
          const nodeId = `branch-${firstBranchLine}-${j}`;
          nodes.push(makeFlowNode(nodeId, entries[j], 0, y, false, false));
          addEdge(prevNodeId, nodeId);
          prevNodeId = nodeId;
          y += 100;
        }
        if (outerMerge) {
          const mergeId = `merge-${firstBranchLine}`;
          nodes.push(makeMergeNode(mergeId, outerMerge, 0, y));
          addEdge(prevNodeId, mergeId);
          prevNodeId = mergeId;
          y += 120 + (outerMerge.branches || []).length * 30;
        }
      }
      continue;
    }

    if (entry.context === "merge") {
      const nodeId = `merge-${nodeIndex++}`;
      nodes.push(makeMergeNode(nodeId, entry, 0, y));
      addEdge(prevNodeId, nodeId);
      prevNodeId = nodeId;
      i++;
      y += 120 + (entry.branches || []).length * 30;
      continue;
    }

    const nodeId = `flow-${nodeIndex++}`;
    const codeLine = codeLines[entry.line - 1]?.trim() || "";
    nodes.push({
      id: nodeId,
      type: "flowNode",
      position: { x: 0, y },
      data: {
        line: entry.line,
        type: entry.type,
        codeLine,
        varName,
        description: describeEntry(codeLine, i === 0),
        inLoop: false,
      },
    });
    addEdge(prevNodeId, nodeId);
    prevNodeId = nodeId;
    i++;
    y += 100;
  }

  return { nodes, edges };
}
