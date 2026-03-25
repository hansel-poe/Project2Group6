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
import { buildFlowGraph, colorForType } from "../lib/flowGraphBuilder.js";

function FlowNodeComponent({ data }) {
  const color = colorForType(data.type);
  return (
    <div className={`flow-node${data.inLoop ? " flow-node--loop" : ""}`}>
      <Handle type="target" position={Position.Top} className="flow-handle" />
      <div className="flow-node-header">
        <code className="flow-node-code">
          {data.codeLine || `line ${data.line}`}
        </code>
        <span className="flow-node-line">L{data.line}</span>
      </div>
      <div className="flow-node-body">
        <span className="flow-node-type" style={{ background: color }}>
          {data.type}
        </span>
        <span className="flow-node-desc">{data.description}</span>
      </div>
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

function MergeNodeComponent({ data }) {
  const resultColor = colorForType(data.type);
  return (
    <div className="merge-node">
      <Handle type="target" position={Position.Top} className="flow-handle" />
      <div className="merge-node-header">
        <span className="merge-node-icon">{"\u2B63"}</span>
        <span className="merge-node-title">branches merge</span>
        <span className="merge-node-line">L{data.line}</span>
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

const nodeTypes = {
  flowNode: FlowNodeComponent,
  loopNode: LoopNodeComponent,
  mergeNode: MergeNodeComponent,
};

export default function FlowGraph({ flows, varName, code }) {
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

  const { nodes, edges } = useMemo(
    () => buildFlowGraph(flows, varName, code, expandedLoops),
    [flows, varName, code, expandedLoops],
  );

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
