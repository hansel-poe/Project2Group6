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

function describeEntry(entry, codeLine, isFirst) {
  if (entry.context === "property") {
    if (entry.prevPropertyType) {
      return `.${entry.property}: ${entry.prevPropertyType} \u2192 ${entry.propertyType}`;
    }
    return `.${entry.property} = ${entry.propertyType}`;
  }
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

  /** Compute vertical gap after a flow node based on its property count. */
  function nodeYGap(entry) {
    const props = entry.properties;
    if (!props) return 100;
    const count = Object.keys(props).length;
    if (count === 0) return 100;
    return 100 + 16 + count * 26;
  }

  function makeFlowNode(id, entry, x, yPos, isInLoop, isFirst) {
    const codeLine = codeLines[entry.line - 1]?.trim() || "";
    const typeForBadge = entry.context === "property" ? entry.propertyType : entry.type;
    return {
      id,
      type: "flowNode",
      position: { x, y: yPos },
      data: {
        line: entry.line,
        type: typeForBadge,
        codeLine,
        varName,
        description: describeEntry(entry, codeLine, isFirst),
        inLoop: isInLoop,
        isPropertyMutation: entry.context === "property",
        properties: entry.properties || null,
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

  // ── Shared helper: render a branch fork (no header node, just edges) ──
  function renderBranchGroup(branchColumns, outerMerge, firstBranchLine, baseX, currentY, idPrefix, isInLoop, currentPrevNodeId) {
    let bY = currentY;
    let bPrev = currentPrevNodeId;

    if (branchColumns.length >= 2) {
      const branchSummaries = branchColumns.map((col, idx) => {
        const lastEntry = col.entries[col.entries.length - 1];
        const srcLine = codeLines[col.branchLine - 1]?.trim() || "";
        let label;
        if (idx === branchColumns.length - 1 && col.branch === "if-else") {
          label = "else";
        } else {
          const condMatch = srcLine.match(/if\s*\((.+?)\)\s*\{?\s*$/);
          label = condMatch ? condMatch[1] : `branch ${idx + 1}`;
        }
        return { label, type: lastEntry.type };
      });

      // Fork directly from previous node — no if-condition node
      const colCount = branchColumns.length;
      const colSpacing = 220;
      const totalWidth = (colCount - 1) * colSpacing;
      const startX = baseX - totalWidth / 2;
      const forkY = bY;
      const lastNodeIds = [];
      let maxY = forkY;

      for (let g = 0; g < colCount; g++) {
        const col = branchColumns[g];
        const colX = startX + g * colSpacing;
        let colY = forkY;
        let lastId = null;
        const edgeLabel = branchSummaries[g].label;

        for (let j = 0; j < col.entries.length; j++) {
          const nodeId = `${idPrefix}branch-${firstBranchLine}-g${g}-${j}`;
          nodes.push(makeFlowNode(nodeId, col.entries[j], colX, colY, isInLoop, false));
          if (j === 0) addEdge(bPrev, nodeId, edgeLabel);
          else addEdge(lastId, nodeId);
          lastId = nodeId;
          colY += nodeYGap(col.entries[j]);
        }

        lastNodeIds.push(lastId);
        maxY = Math.max(maxY, colY);
      }

      bY = maxY + 20;

      if (outerMerge) {
        const mergeId = `${idPrefix}merge-${firstBranchLine}`;
        nodes.push({
          id: mergeId,
          type: "mergeNode",
          position: { x: baseX, y: bY },
          data: {
            line: outerMerge.line,
            type: outerMerge.type,
            branches: branchSummaries,
            varName,
          },
        });
        for (const lid of lastNodeIds) addEdge(lid, mergeId);
        bPrev = mergeId;
        bY += 120 + branchSummaries.length * 30;
      } else {
        bPrev = lastNodeIds[lastNodeIds.length - 1];
      }
    } else {
      const entries = branchColumns[0]?.entries || [];
      for (let j = 0; j < entries.length; j++) {
        const nodeId = `${idPrefix}branch-${firstBranchLine}-${j}`;
        nodes.push(makeFlowNode(nodeId, entries[j], baseX, bY, isInLoop, false));
        addEdge(bPrev, nodeId);
        bPrev = nodeId;
        bY += nodeYGap(entries[j]);
      }
      if (outerMerge) {
        const mergeId = `${idPrefix}merge-${firstBranchLine}`;
        nodes.push(makeMergeNode(mergeId, outerMerge, baseX, bY));
        addEdge(bPrev, mergeId);
        bPrev = mergeId;
        bY += 120 + (outerMerge.branches || []).length * 30;
      }
    }

    return { y: bY, prevNodeId: bPrev };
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

        let j = 0;
        while (j < loopEntries.length) {
          const le = loopEntries[j];

          // Branch fork inside loop
          if (le.branch != null) {
            const firstBranchLine = le.branchLine;
            const branchColumns = [];
            const columnMap = new Map();

            while (j < loopEntries.length && loopEntries[j].branch != null) {
              const f = loopEntries[j];
              const key = `${f.branchLine}-${f.branch}`;
              if (!columnMap.has(key)) {
                const col = { entries: [], branchLine: f.branchLine, branch: f.branch };
                columnMap.set(key, col);
                branchColumns.push(col);
              }
              columnMap.get(key).entries.push(f);
              j++;
            }

            let outerMerge = null;
            while (j < loopEntries.length && loopEntries[j].context === "merge") {
              outerMerge = loopEntries[j];
              j++;
            }

            const result = renderBranchGroup(
              branchColumns, outerMerge, firstBranchLine,
              40, y, `loop-${loopLine}-`, true, prevNodeId,
            );
            y = result.y;
            prevNodeId = result.prevNodeId;
            continue;
          }

          if (le.context === "merge") {
            const nodeId = `loop-${loopLine}-entry-${j}`;
            nodes.push(makeMergeNode(nodeId, le, 40, y));
            addEdge(prevNodeId, nodeId);
            prevNodeId = nodeId;
            j++;
            y += 120 + (le.branches || []).length * 30;
            continue;
          }

          const nodeId = `loop-${loopLine}-entry-${j}`;
          nodes.push(makeFlowNode(nodeId, le, 40, y, true, false));
          addEdge(prevNodeId, nodeId);
          prevNodeId = nodeId;
          j++;
          y += nodeYGap(le);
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

      const result = renderBranchGroup(
        branchColumns, outerMerge, firstBranchLine,
        0, y, "", false, prevNodeId,
      );
      y = result.y;
      prevNodeId = result.prevNodeId;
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

    // ── Function call with return paths ─────────────────────────────
    if (entry.functionCall && entry.functionCall.returnPaths.length > 0) {
      const fc = entry.functionCall;
      const paths = fc.returnPaths;

      // Function call header node
      const headerId = `fn-${nodeIndex++}`;
      nodes.push({
        id: headerId,
        type: "functionCallNode",
        position: { x: 0, y },
        data: {
          functionName: fc.functionName,
          line: entry.line,
          codeLine: codeLines[entry.line - 1]?.trim() || "",
        },
      });
      addEdge(prevNodeId, headerId);
      y += 90;

      if (paths.length > 1) {
        // Fan out all return paths side by side
        const colSpacing = 200;
        const totalWidth = (paths.length - 1) * colSpacing;
        const startX = -totalWidth / 2;
        const pathIds = [];

        for (let p = 0; p < paths.length; p++) {
          const rp = paths[p];
          const pathId = `fn-path-${nodeIndex++}`;
          const rpCodeLine = codeLines[rp.line - 1]?.trim() || "";
          nodes.push({
            id: pathId,
            type: "flowNode",
            position: { x: startX + p * colSpacing, y },
            data: {
              line: rp.line,
              type: rp.type,
              codeLine: rpCodeLine,
              varName,
              description: "return path",
              inLoop: false,
              isPropertyMutation: false,
              properties: null,
            },
          });
          addEdge(headerId, pathId);
          pathIds.push(pathId);
        }

        y += 100;

        // Merge node
        const mergeId = `fn-merge-${nodeIndex++}`;
        const branches = paths.map((rp) => ({ label: `line ${rp.line}`, type: rp.type }));
        nodes.push({
          id: mergeId,
          type: "mergeNode",
          position: { x: 0, y },
          data: { line: entry.line, type: entry.type, branches, varName },
        });
        for (const pid of pathIds) addEdge(pid, mergeId);
        prevNodeId = mergeId;
        y += 120 + branches.length * 30;
      } else {
        // Single return path — just connect header to the assignment node
        prevNodeId = headerId;
      }

      // Assignment result node
      const resultId = `flow-${nodeIndex++}`;
      const codeLine = codeLines[entry.line - 1]?.trim() || "";
      nodes.push({
        id: resultId,
        type: "flowNode",
        position: { x: 0, y },
        data: {
          line: entry.line,
          type: entry.type,
          codeLine,
          varName,
          description: i === 0 ? "declared" : "reassigned",
          inLoop: false,
          isPropertyMutation: false,
          properties: entry.properties || null,
        },
      });
      addEdge(prevNodeId, resultId);
      prevNodeId = resultId;
      i++;
      y += nodeYGap(entry);
      continue;
    }

    const nodeId = `flow-${nodeIndex++}`;
    const codeLine = codeLines[entry.line - 1]?.trim() || "";
    const typeForBadge = entry.context === "property" ? entry.propertyType : entry.type;
    nodes.push({
      id: nodeId,
      type: "flowNode",
      position: { x: 0, y },
      data: {
        line: entry.line,
        type: typeForBadge,
        codeLine,
        varName,
        description: describeEntry(entry, codeLine, i === 0),
        inLoop: false,
        isPropertyMutation: entry.context === "property",
        properties: entry.properties || null,
      },
    });
    addEdge(prevNodeId, nodeId);
    prevNodeId = nodeId;
    i++;
    y += nodeYGap(entry);
  }

  return { nodes, edges };
}
