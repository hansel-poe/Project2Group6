import React, { useState, useMemo, useCallback, useEffect } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./FlowGraph.css";
import {
  buildFlowGraph,
  colorForType,
  findEnclosingLoopLines,
} from "../lib/flowGraphBuilder.js";

function FlowNodeComponent({ data }) {
  const color = colorForType(data.type);
  const classNames = ["flow-node"];
  if (data.inLoop) classNames.push("flow-node--loop");
  if (data.isPropertyMutation) classNames.push("flow-node--property");
  if (data.highlighted) classNames.push("flow-node--highlighted");
  const handleLineClick = (e) => {
    e.stopPropagation();
    if (data.onJumpToLine) data.onJumpToLine(data.line);
  };
  return (
    <div className={classNames.join(" ")}>
      <Handle type="target" position={Position.Top} className="flow-handle" />
      <div className="flow-node-header">
        <code className="flow-node-code">
          {data.codeLine || `line ${data.line}`}
        </code>
        <span className="flow-node-line flow-node-line--clickable" onClick={handleLineClick}>L{data.line}</span>
      </div>
      <div className="flow-node-body">
        <span className="flow-node-type" style={{ background: color }}>
          {data.type}
        </span>
        <span className="flow-node-desc">{data.description}</span>
      </div>
      {data.properties && (
        <div className="flow-node-properties">
          {Object.entries(data.properties).map(([k, v]) => (
            <div key={k} className="flow-node-prop">
              <span className="flow-node-prop-name">.{k}</span>
              <span className="flow-node-prop-type" style={{ background: colorForType(v) }}>{v}</span>
            </div>
          ))}
        </div>
      )}
      <Handle
        type="source"
        position={Position.Bottom}
        className="flow-handle"
      />
    </div>
  );
}

// ─── Custom node: collapsible loop block ────────────────────────────────

function LoopNodeComponent({ data }) {
  const handleLineClick = (e) => {
    e.stopPropagation();
    if (data.onJumpToLine) data.onJumpToLine(data.loopLine);
  };
  return (
    <div
      className={`loop-node${data.collapsed ? " loop-node--collapsed" : ""}`}
    >
      <Handle type="target" position={Position.Top} className="flow-handle" />
      <div className="loop-node-header">
        <span className="loop-node-icon">
          {data.collapsed ? "\u25B6" : "\u25BC"}
        </span>
        <code className="loop-node-code">{data.loopLabel}</code>
        <span className="flow-node-line flow-node-line--clickable" onClick={handleLineClick}>L{data.loopLine}</span>
      </div>
      {data.collapsed && (
        <div className="loop-node-summary">
          <span className="loop-node-var">{data.varName}</span>
          {data.typeChanged ? (
            <>
              <span
                className="loop-node-type"
                style={{ background: colorForType(data.firstType) }}
              >
                {data.firstType}
              </span>
              <span className="loop-node-arrow">{"\u2192"}</span>
              <span
                className="loop-node-type"
                style={{ background: colorForType(data.lastType) }}
              >
                {data.lastType}
              </span>
            </>
          ) : (
            <>
              <span className="loop-node-stays">stays</span>
              <span
                className="loop-node-type"
                style={{ background: colorForType(data.firstType) }}
              >
                {data.firstType}
              </span>
            </>
          )}
        </div>
      )}
      <div className="loop-node-hint">
        {data.collapsed
          ? `Click to expand (${data.entryCount} change${data.entryCount !== 1 ? "s" : ""})`
          : "Click to collapse"}
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="flow-handle"
      />
    </div>
  );
}

function FunctionCallNodeComponent({ data }) {
  const handleLineClick = (e) => {
    e.stopPropagation();
    if (data.onJumpToLine) data.onJumpToLine(data.line);
  };
  return (
    <div className="fn-call-node">
      <Handle type="target" position={Position.Top} className="flow-handle" />
      <div className="fn-call-node-header">
        <span className="fn-call-node-icon">{"\u0192"}</span>
        <code className="fn-call-node-name">{data.functionName}()</code>
        <span className="flow-node-line flow-node-line--clickable" onClick={handleLineClick}>L{data.line}</span>
      </div>
      <div className="fn-call-node-code">
        <code>{data.codeLine}</code>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="flow-handle"
      />
    </div>
  );
}

function MergeNodeComponent({ data }) {
  const resultColor = colorForType(data.type);
  const handleLineClick = (e) => {
    e.stopPropagation();
    if (data.onJumpToLine) data.onJumpToLine(data.line);
  };
  return (
    <div className="merge-node">
      <Handle type="target" position={Position.Top} className="flow-handle" />
      <div className="merge-node-header">
        <span className="merge-node-icon">{"\u2B63"}</span>
        <span className="merge-node-title">branches merge</span>
        <span className="merge-node-line flow-node-line--clickable" onClick={handleLineClick}>L{data.line}</span>
      </div>
      <div className="merge-node-branches">
        {data.branches.map((b, idx) => (
          <div key={idx} className="merge-node-branch">
            <span className="merge-node-branch-label">{b.label}</span>
            <span
              className="merge-node-branch-type"
              style={{ background: colorForType(b.type) }}
            >
              {b.type}
            </span>
          </div>
        ))}
      </div>
      <div className="merge-node-result">
        <span className="merge-node-result-label">result</span>
        <span
          className="merge-node-result-type"
          style={{ background: resultColor }}
        >
          {data.type}
        </span>
      </div>
      <Handle
        type="source"
        position={Position.Bottom}
        className="flow-handle"
      />
    </div>
  );
}

function AnchorNodeComponent() {
  return (
    <div
      style={{
        width: 1,
        height: 1,
        opacity: 0,
        pointerEvents: "none",
      }}
    >
      <Handle type="target" position={Position.Top} className="flow-handle" />
      <Handle
        type="source"
        position={Position.Bottom}
        className="flow-handle"
      />
    </div>
  );
}

const nodeTypes = {
  flowNode: FlowNodeComponent,
  loopNode: LoopNodeComponent,
  functionCallNode: FunctionCallNodeComponent,
  mergeNode: MergeNodeComponent,
  anchorNode: AnchorNodeComponent,
};

export default function FlowGraph({ flows, varName, code, highlightedCauses, onJumpToLine }) {
  const [expandedLoops, setExpandedLoops] = useState(new Set());

  useEffect(() => {
    setExpandedLoops(new Set());
  }, [flows, varName]);

  const toggleLoop = useCallback((loopLine) => {
    setExpandedLoops((prev) => {
      const next = new Set(prev);
      if (next.has(loopLine)) next.delete(loopLine);
      else next.add(loopLine);
      return next;
    });
  }, []);

  const { nodes: rawNodes, edges } = useMemo(
    () => buildFlowGraph(flows, varName, code, expandedLoops),
    [flows, varName, code, expandedLoops],
  );

  const highlightedLines = useMemo(() => {
    if (!highlightedCauses) return new Set();
    const lines = new Set();
    for (const c of highlightedCauses) {
      if (c.varName === varName) lines.add(c.line);
    }
    return lines;
  }, [highlightedCauses, varName]);

  const highlightedLoopLines = useMemo(
    () => findEnclosingLoopLines(flows, highlightedLines),
    [flows, highlightedLines],
  );

  useEffect(() => {
    if (highlightedLoopLines.size === 0) return;
    setExpandedLoops((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const loopLine of highlightedLoopLines) {
        if (next.has(loopLine)) continue;
        next.add(loopLine);
        changed = true;
      }
      return changed ? next : prev;
    });
  }, [highlightedLoopLines]);

  const nodes = useMemo(() => {
    return rawNodes.map((n) => {
      const needsHighlight = highlightedLines.size > 0 && n.data.line && highlightedLines.has(n.data.line);
      if (!onJumpToLine && !needsHighlight) return n;
      return {
        ...n,
        data: {
          ...n.data,
          ...(onJumpToLine ? { onJumpToLine } : {}),
          ...(needsHighlight ? { highlighted: true } : {}),
        },
      };
    });
  }, [rawNodes, highlightedLines, onJumpToLine]);

  const onNodeClick = useCallback(
    (_event, node) => {
      if (node.type === "loopNode" && node.data.loopLine != null) {
        toggleLoop(node.data.loopLine);
      }
    },
    [toggleLoop],
  );

  if (!flows || flows.length === 0) {
    return (
      <div className="flow-graph-empty">
        <p>No type flow data to display.</p>
        <p className="flow-hint">
          Select a tracked variable above, or write code that declares global
          variables.
        </p>
      </div>
    );
  }

  return (
    <div className="flow-graph">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={onNodeClick}
        fitView
        fitViewOptions={{ padding: 0.3 }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        panOnDrag
        zoomOnScroll
        deleteKeyCode={null}
        selectionKeyCode={null}
        panActivationKeyCode={null}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#333" gap={20} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
