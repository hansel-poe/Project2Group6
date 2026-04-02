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

function normalizeLoopPath(entry) {
  if (Array.isArray(entry.loopPath)) return [...entry.loopPath];
  if (entry.loopLine != null) return [entry.loopLine];
  return [];
}

export function findEnclosingLoopLines(flows, highlightedLines) {
  const loopLines = new Set();
  if (!flows || !highlightedLines || highlightedLines.size === 0) {
    return loopLines;
  }

  for (const entry of flows) {
    if (!highlightedLines.has(entry.line)) continue;
    for (const loopLine of normalizeLoopPath(entry)) {
      loopLines.add(loopLine);
    }
  }

  return loopLines;
}

function normalizeBranchPath(entry) {
  if (Array.isArray(entry.branchPath)) {
    return entry.branchPath.map(({ line, type }) => ({ line, type }));
  }
  if (entry.branch != null && entry.branchLine != null) {
    return [{ line: entry.branchLine, type: entry.branch }];
  }
  return [];
}

function loopPathStartsWith(path, prefix) {
  if (prefix.length > path.length) return false;
  for (let i = 0; i < prefix.length; i++) {
    if (path[i] !== prefix[i]) return false;
  }
  return true;
}

function branchContextEquals(a, b) {
  return a?.line === b?.line && a?.type === b?.type;
}

function branchPathStartsWith(path, prefix) {
  if (prefix.length > path.length) return false;
  for (let i = 0; i < prefix.length; i++) {
    if (!branchContextEquals(path[i], prefix[i])) return false;
  }
  return true;
}

function scopeMatches(entry, scope) {
  const loopPath = normalizeLoopPath(entry);
  const branchPath = normalizeBranchPath(entry);
  if (loopPath.length !== scope.loopPath.length) return false;
  if (branchPath.length !== scope.branchPath.length) return false;
  return (
    loopPathStartsWith(loopPath, scope.loopPath) &&
    branchPathStartsWith(branchPath, scope.branchPath)
  );
}

function isImmediateLoopMerge(entry, scope, loopLine) {
  return (
    entry.context === "merge" &&
    entry.line === loopLine &&
    scopeMatches(entry, scope)
  );
}

function isImmediateBranchMerge(entry, scope, branchLine) {
  return (
    entry.context === "merge" &&
    entry.line === branchLine &&
    scopeMatches(entry, scope)
  );
}

function parseFlowTree(
  entries,
  scope = { loopPath: [], branchPath: [] },
  startIndex = 0,
) {
  const nodes = [];
  let index = startIndex;

  while (index < entries.length) {
    const entry = entries[index];
    const loopPath = normalizeLoopPath(entry);
    const branchPath = normalizeBranchPath(entry);

    if (
      !loopPathStartsWith(loopPath, scope.loopPath) ||
      !branchPathStartsWith(branchPath, scope.branchPath)
    ) {
      break;
    }

    if (loopPath.length > scope.loopPath.length) {
      const loopLine = loopPath[scope.loopPath.length];
      const parsedLoop = parseLoopNode(entries, index, scope, loopLine);
      nodes.push(parsedLoop.node);
      index = parsedLoop.nextIndex;
      continue;
    }

    if (branchPath.length > scope.branchPath.length) {
      const branchLine = branchPath[scope.branchPath.length].line;
      const parsedBranch = parseBranchNode(entries, index, scope, branchLine);
      nodes.push(parsedBranch.node);
      index = parsedBranch.nextIndex;
      continue;
    }

    nodes.push({ type: "entry", entry });
    index++;
  }

  return { nodes, nextIndex: index };
}

function collectBranchColumns(entries, startIndex, scope, branchLine) {
  const columns = [];
  const seen = new Set();

  for (let i = startIndex; i < entries.length; i++) {
    const entry = entries[i];
    const loopPath = normalizeLoopPath(entry);
    const branchPath = normalizeBranchPath(entry);

    if (
      !loopPathStartsWith(loopPath, scope.loopPath) ||
      !branchPathStartsWith(branchPath, scope.branchPath)
    ) {
      break;
    }

    if (isImmediateBranchMerge(entry, scope, branchLine)) {
      break;
    }

    const nextContext = branchPath[scope.branchPath.length];
    if (!nextContext) {
      if (columns.length > 0) break;
      continue;
    }

    if (nextContext.line !== branchLine) {
      if (columns.length > 0) break;
      continue;
    }

    const key = `${nextContext.line}-${nextContext.type}`;
    if (!seen.has(key)) {
      seen.add(key);
      columns.push({
        branch: nextContext.type,
        branchLine,
        nodes: [],
      });
    }
  }

  return columns;
}

function parseLoopNode(entries, startIndex, scope, loopLine) {
  const loopScope = {
    loopPath: [...scope.loopPath, loopLine],
    branchPath: scope.branchPath,
  };
  const parsedChildren = parseFlowTree(entries, loopScope, startIndex);
  const rawEntries = entries.slice(startIndex, parsedChildren.nextIndex);

  let merge = null;
  let nextIndex = parsedChildren.nextIndex;
  if (
    nextIndex < entries.length &&
    isImmediateLoopMerge(entries[nextIndex], scope, loopLine)
  ) {
    merge = entries[nextIndex];
    nextIndex++;
  }

  return {
    node: {
      type: "loop",
      loopLine,
      rawEntries,
      children: parsedChildren.nodes,
      merge,
    },
    nextIndex,
  };
}

function parseBranchNode(entries, startIndex, scope, branchLine) {
  const columns = collectBranchColumns(entries, startIndex, scope, branchLine);
  let nextIndex = startIndex;

  for (const column of columns) {
    const columnScope = {
      loopPath: scope.loopPath,
      branchPath: [
        ...scope.branchPath,
        { line: branchLine, type: column.branch },
      ],
    };
    const parsedColumn = parseFlowTree(entries, columnScope, nextIndex);
    column.nodes = parsedColumn.nodes;
    nextIndex = parsedColumn.nextIndex;
  }

  let merge = null;
  if (
    nextIndex < entries.length &&
    isImmediateBranchMerge(entries[nextIndex], scope, branchLine)
  ) {
    merge = entries[nextIndex];
    nextIndex++;
  }

  return {
    node: {
      type: "branch",
      branchLine,
      columns,
      merge,
    },
    nextIndex,
  };
}

function treeWidth(node) {
  if (node.type === "entry") return 1;
  if (node.type === "loop") {
    let max = 1;
    for (const child of node.children) {
      max = Math.max(max, treeWidth(child));
    }
    return max;
  }
  if (node.type === "branch") {
    let total = 0;
    for (const column of node.columns) {
      let columnWidth = 1;
      for (const child of column.nodes) {
        columnWidth = Math.max(columnWidth, treeWidth(child));
      }
      total += columnWidth;
    }
    return Math.max(total, 1);
  }
  return 1;
}

function findLastEntry(node) {
  if (node.type === "entry") return node.entry;
  if (node.type === "loop") {
    if (node.merge) return node.merge;
    if (node.children.length > 0) {
      return findLastEntry(node.children[node.children.length - 1]);
    }
    return null;
  }
  if (node.type === "branch") {
    if (node.merge) return node.merge;
    const lastColumn = node.columns[node.columns.length - 1];
    if (!lastColumn) return null;
    for (let i = lastColumn.nodes.length - 1; i >= 0; i--) {
      const lastEntry = findLastEntry(lastColumn.nodes[i]);
      if (lastEntry) return lastEntry;
    }
  }
  return null;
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
  const tree = parseFlowTree(flows).nodes;
  const nodes = [];
  const edges = [];
  let nodeIndex = 0;

  function addEdge(fromId, toId, label) {
    if (fromId) edges.push(makeEdge(fromId, toId, label));
  }

  function nodeYGap(entry) {
    const props = entry.properties;
    if (!props) return 100;
    const count = Object.keys(props).length;
    if (count === 0) return 100;
    return 100 + 16 + count * 26;
  }

  function makeFlowNode(id, entry, x, yPos, isInLoop, isFirst) {
    const codeLine = codeLines[entry.line - 1]?.trim() || "";
    const typeForBadge =
      entry.context === "property" ? entry.propertyType : entry.type;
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

  function makeAnchorNode(id, x, yPos) {
    return {
      id,
      type: "anchorNode",
      position: { x, y: yPos },
      data: {},
    };
  }

  function renderEntryNode(
    entry,
    baseX,
    currentY,
    idPrefix,
    isInLoop,
    prevNodeId,
    isFirstEntry,
    incomingLabel,
  ) {
    if (entry.context === "merge") {
      const nodeId = `${idPrefix}merge-${nodeIndex++}`;
      nodes.push(makeMergeNode(nodeId, entry, baseX, currentY));
      addEdge(prevNodeId, nodeId, incomingLabel);
      return {
        y: currentY + 120 + (entry.branches || []).length * 30,
        prevNodeId: nodeId,
      };
    }

    if (entry.functionCall && entry.functionCall.returnPaths.length > 0) {
      return renderFunctionCall(
        entry,
        baseX,
        currentY,
        idPrefix,
        prevNodeId,
        isFirstEntry,
        incomingLabel,
      );
    }

    const nodeId = `${idPrefix}flow-${nodeIndex++}`;
    nodes.push(
      makeFlowNode(nodeId, entry, baseX, currentY, isInLoop, isFirstEntry),
    );
    addEdge(prevNodeId, nodeId, incomingLabel);
    return { y: currentY + nodeYGap(entry), prevNodeId: nodeId };
  }

  function renderFunctionCall(
    entry,
    baseX,
    currentY,
    idPrefix,
    prevNodeId,
    isFirstEntry,
    incomingLabel,
  ) {
    const callInfo = entry.functionCall;
    const paths = callInfo.returnPaths;
    let y = currentY;

    const headerId = `${idPrefix}fn-${nodeIndex++}`;
    nodes.push({
      id: headerId,
      type: "functionCallNode",
      position: { x: baseX, y },
      data: {
        functionName: callInfo.functionName,
        line: entry.line,
        codeLine: codeLines[entry.line - 1]?.trim() || "",
      },
    });
    addEdge(prevNodeId, headerId, incomingLabel);
    y += 90;

    let lastId = headerId;

    if (paths.length > 1) {
      const colSpacing = 200;
      const totalWidth = (paths.length - 1) * colSpacing;
      const startX = baseX - totalWidth / 2;
      const pathIds = [];

      for (let p = 0; p < paths.length; p++) {
        const returnPath = paths[p];
        const pathId = `${idPrefix}fn-path-${nodeIndex++}`;
        const pathCodeLine = codeLines[returnPath.line - 1]?.trim() || "";
        nodes.push({
          id: pathId,
          type: "flowNode",
          position: { x: startX + p * colSpacing, y },
          data: {
            line: returnPath.line,
            type: returnPath.type,
            codeLine: pathCodeLine,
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

      const mergeId = `${idPrefix}fn-merge-${nodeIndex++}`;
      const branches = paths.map((returnPath) => ({
        label: `line ${returnPath.line}`,
        type: returnPath.type,
      }));
      nodes.push({
        id: mergeId,
        type: "mergeNode",
        position: { x: baseX, y },
        data: {
          line: entry.line,
          type: entry.type,
          branches,
          varName,
        },
      });
      for (const pathId of pathIds) addEdge(pathId, mergeId);
      lastId = mergeId;
      y += 120 + branches.length * 30;
    }

    const resultId = `${idPrefix}flow-${nodeIndex++}`;
    const codeLine = codeLines[entry.line - 1]?.trim() || "";
    nodes.push({
      id: resultId,
      type: "flowNode",
      position: { x: baseX, y },
      data: {
        line: entry.line,
        type: entry.type,
        codeLine,
        varName,
        description: isFirstEntry ? "declared" : "reassigned",
        inLoop: false,
        isPropertyMutation: false,
        properties: entry.properties || null,
      },
    });
    addEdge(lastId, resultId);
    y += nodeYGap(entry);
    return { y, prevNodeId: resultId };
  }

  function renderTree(
    treeNode,
    baseX,
    currentY,
    idPrefix,
    isInLoop,
    prevNodeId,
    isFirstEntry,
    incomingLabel,
  ) {
    if (treeNode.type === "entry") {
      return renderEntryNode(
        treeNode.entry,
        baseX,
        currentY,
        idPrefix,
        isInLoop,
        prevNodeId,
        isFirstEntry,
        incomingLabel,
      );
    }
    if (treeNode.type === "branch") {
      return renderBranchTree(
        treeNode,
        baseX,
        currentY,
        idPrefix,
        isInLoop,
        prevNodeId,
        incomingLabel,
      );
    }
    if (treeNode.type === "loop") {
      return renderLoopTree(
        treeNode,
        baseX,
        currentY,
        idPrefix,
        prevNodeId,
        incomingLabel,
      );
    }
    return { y: currentY, prevNodeId };
  }

  function renderBranchTree(
    branchNode,
    baseX,
    currentY,
    idPrefix,
    isInLoop,
    prevNodeId,
    incomingLabel,
  ) {
    const { branchLine, columns, merge } = branchNode;
    const nestedBranchLabelGap = 70;
    let y = currentY;
    let sourceId = prevNodeId;

    if (incomingLabel) {
      const anchorId = `${idPrefix}anchor-${nodeIndex++}`;
      nodes.push(makeAnchorNode(anchorId, baseX, currentY));
      addEdge(prevNodeId, anchorId, incomingLabel);
      sourceId = anchorId;
      y += nestedBranchLabelGap;
    }

    if (columns.length >= 2) {
      const branchSummaries = columns.map((column, idx) => {
        const lastEntry =
          column.nodes.length > 0
            ? findLastEntry(column.nodes[column.nodes.length - 1])
            : null;
        const srcLine = codeLines[column.branchLine - 1]?.trim() || "";
        let label;
        if (idx === columns.length - 1 && column.branch === "if-else") {
          label = "else";
        } else {
          const condMatch = srcLine.match(/if\s*\((.+?)\)\s*\{?\s*$/);
          label = condMatch ? condMatch[1] : `branch ${idx + 1}`;
        }
        return { label, type: lastEntry ? lastEntry.type : "" };
      });

      const colWidths = columns.map((column) => {
        let width = 1;
        for (const child of column.nodes) {
          width = Math.max(width, treeWidth(child));
        }
        return width;
      });

      const totalLeafCols = colWidths.reduce((sum, width) => sum + width, 0);
      const colSpacing = 220;
      const totalWidth = (totalLeafCols - 1) * colSpacing;
      const startX = baseX - totalWidth / 2;
      const forkY = y;
      const lastNodeIds = [];
      let maxY = forkY;
      let leafOffset = 0;

      for (let colIndex = 0; colIndex < columns.length; colIndex++) {
        const column = columns[colIndex];
        const colLeafWidth = colWidths[colIndex];
        const colCenterX =
          startX + (leafOffset + (colLeafWidth - 1) / 2) * colSpacing;
        leafOffset += colLeafWidth;

        let colY = forkY;
        let lastId = null;

        for (let nodePos = 0; nodePos < column.nodes.length; nodePos++) {
          const childNode = column.nodes[nodePos];
          const parentId = lastId || sourceId;
          const edgeLabel = lastId ? undefined : branchSummaries[colIndex].label;
          const rendered = renderTree(
            childNode,
            colCenterX,
            colY,
            `${idPrefix}branch-${branchLine}-g${colIndex}-n${nodePos}-`,
            isInLoop,
            parentId,
            false,
            edgeLabel,
          );
          colY = rendered.y;
          lastId = rendered.prevNodeId;
        }

        lastNodeIds.push(lastId || sourceId);
        maxY = Math.max(maxY, colY);
      }

      y = maxY + 20;

      if (merge) {
        const mergeId = `${idPrefix}merge-${branchLine}-${nodeIndex++}`;
        nodes.push({
          id: mergeId,
          type: "mergeNode",
          position: { x: baseX, y },
          data: {
            line: merge.line,
            type: merge.type,
            branches: branchSummaries,
            varName,
          },
        });
        for (const lastId of lastNodeIds) addEdge(lastId, mergeId);
        y += 120 + branchSummaries.length * 30;
        return { y, prevNodeId: mergeId };
      }

      return {
        y,
        prevNodeId: lastNodeIds[lastNodeIds.length - 1] || sourceId,
      };
    }

    let prev = sourceId;
    const inlineNodes = columns[0]?.nodes || [];
    for (let i = 0; i < inlineNodes.length; i++) {
      const rendered = renderTree(
        inlineNodes[i],
        baseX,
        y,
        `${idPrefix}branch-${branchLine}-n${i}-`,
        isInLoop,
        prev,
        false,
      );
      y = rendered.y;
      prev = rendered.prevNodeId;
    }

    if (merge) {
      const mergeId = `${idPrefix}merge-${branchLine}-${nodeIndex++}`;
      nodes.push(makeMergeNode(mergeId, merge, baseX, y));
      addEdge(prev, mergeId);
      prev = mergeId;
      y += 120 + (merge.branches || []).length * 30;
    }

    return { y, prevNodeId: prev };
  }

  function renderLoopTree(
    loopNode,
    baseX,
    currentY,
    idPrefix,
    prevNodeId,
    incomingLabel,
  ) {
    const { loopLine, rawEntries, children, merge } = loopNode;
    const isExpanded = expandedLoops.has(loopLine);
    const loopCode = codeLines[loopLine - 1]?.trim() || `Loop at line ${loopLine}`;
    const loopLabel =
      loopCode.length > 40 ? loopCode.slice(0, 37) + "..." : loopCode;
    const firstType = rawEntries[0]?.type || merge?.type || "any";
    const lastType = merge?.type || rawEntries[rawEntries.length - 1]?.type || firstType;
    const typeChanged = firstType !== lastType;
    const entryCount = rawEntries.length + (merge ? 1 : 0);
    let y = currentY;

    if (!isExpanded) {
      const nodeId = `${idPrefix}loop-${loopLine}-${nodeIndex++}`;
      nodes.push({
        id: nodeId,
        type: "loopNode",
        position: { x: baseX, y },
        data: {
          loopLine,
          loopLabel,
          varName,
          firstType,
          lastType,
          typeChanged,
          entryCount,
          collapsed: true,
        },
      });
      addEdge(prevNodeId, nodeId, incomingLabel);
      return { y: y + 140, prevNodeId: nodeId };
    }

    const headerId = `${idPrefix}loop-header-${loopLine}-${nodeIndex++}`;
    nodes.push({
      id: headerId,
      type: "loopNode",
      position: { x: baseX, y },
      data: {
        loopLine,
        loopLabel,
        varName,
        firstType,
        lastType,
        typeChanged,
        entryCount,
        collapsed: false,
      },
    });
    addEdge(prevNodeId, headerId, incomingLabel);
    y += 120;

    const bodyX = baseX + 40;
    let prev = headerId;

    for (let i = 0; i < children.length; i++) {
      const rendered = renderTree(
        children[i],
        bodyX,
        y,
        `${idPrefix}loop-${loopLine}-n${i}-`,
        true,
        prev,
        false,
      );
      y = rendered.y;
      prev = rendered.prevNodeId;
    }

    if (merge) {
      const renderedMerge = renderEntryNode(
        merge,
        bodyX,
        y,
        `${idPrefix}loop-${loopLine}-merge-`,
        false,
        prev,
        false,
      );
      y = renderedMerge.y;
      prev = renderedMerge.prevNodeId;
    }

    return { y, prevNodeId: prev };
  }

  let y = 0;
  let prevNodeId = null;

  for (let i = 0; i < tree.length; i++) {
    const rendered = renderTree(
      tree[i],
      0,
      y,
      "",
      false,
      prevNodeId,
      i === 0,
    );
    y = rendered.y;
    prevNodeId = rendered.prevNodeId;
  }

  return { nodes, edges };
}
