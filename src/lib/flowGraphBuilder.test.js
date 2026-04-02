import { describe, expect, test } from "@jest/globals";
import { runSource } from "../../JSTypeChecker/src/ui/main.js";
import { buildFlowGraph, findEnclosingLoopLines } from "./flowGraphBuilder.js";

function findNodeByLine(graph, line) {
  return graph.nodes.find((node) => node.data?.line === line);
}

function findLoopNode(graph, loopLine) {
  return graph.nodes.find(
    (node) => node.type === "loopNode" && node.data?.loopLine === loopLine,
  );
}

function edgeExists(graph, matcher) {
  return graph.edges.some(matcher);
}

describe("flowGraphBuilder nested hierarchy", () => {
  test("nested if keeps the outer fork ahead of the inner fork", () => {
    const source = `let x = 0;
if (cond1) {
  if (cond2) {
    x = "inner";
  } else {
    x = true;
  }
} else {
  x = 42;
}`;
    const result = runSource(source);
    const graph = buildFlowGraph(result.typeFlows.x, "x", source, new Set());

    const initNode = findNodeByLine(graph, 1);
    const outerElseNode = findNodeByLine(graph, 9);
    const thenAnchor = graph.nodes.find(
      (node) =>
        node.type === "anchorNode" &&
        edgeExists(
          graph,
          (edge) =>
            edge.source === initNode.id &&
            edge.target === node.id &&
            edge.label === "cond1",
        ),
    );

    expect(initNode).toBeDefined();
    expect(outerElseNode).toBeDefined();
    expect(
      edgeExists(
        graph,
        (edge) =>
          edge.source === initNode.id &&
          edge.target === outerElseNode.id &&
          edge.label === "else",
      ),
    ).toBe(true);
    expect(thenAnchor).toBeDefined();
    expect(
      edgeExists(
        graph,
        (edge) =>
          edge.source === thenAnchor.id &&
          findNodeByLine(graph, 4)?.id === edge.target &&
          edge.label === "cond2",
      ),
    ).toBe(true);
    expect(
      edgeExists(
        graph,
        (edge) =>
          edge.source === thenAnchor.id &&
          findNodeByLine(graph, 6)?.id === edge.target &&
          edge.label === "else",
      ),
    ).toBe(true);
    expect(
      edgeExists(
        graph,
        (edge) =>
          edge.source === initNode.id &&
          [4, 6].includes(graph.nodes.find((node) => node.id === edge.target)?.data?.line),
      ),
    ).toBe(false);
  });

  test("expanded nested loops keep the outer loop and outer branch ahead of inner children", () => {
    const source = `let x = 0;

for (let i = 0; i < 3; i++) {
  for (let j = 0; j < 2; j++) {
    if (i === 0) {
      if (j === 0) {
        x = "origin";
      } else {
        x = true;
      }
    } else {
      x = i + j;
    }
  }
}`;
    const result = runSource(source);
    const graph = buildFlowGraph(
      result.typeFlows.x,
      "x",
      source,
      new Set([3, 4]),
    );

    const initNode = findNodeByLine(graph, 1);
    const outerLoopNode = findLoopNode(graph, 3);
    const innerLoopNode = findLoopNode(graph, 4);
    const outerElseNode = findNodeByLine(graph, 12);
    const thenAnchor = graph.nodes.find(
      (node) =>
        node.type === "anchorNode" &&
        edgeExists(
          graph,
          (edge) =>
            edge.source === innerLoopNode.id &&
            edge.target === node.id &&
            edge.label === "i === 0",
        ),
    );

    expect(initNode).toBeDefined();
    expect(outerLoopNode).toBeDefined();
    expect(innerLoopNode).toBeDefined();
    expect(
      edgeExists(
        graph,
        (edge) => edge.source === initNode.id && edge.target === outerLoopNode.id,
      ),
    ).toBe(true);
    expect(
      edgeExists(
        graph,
        (edge) =>
          edge.source === outerLoopNode.id && edge.target === innerLoopNode.id,
      ),
    ).toBe(true);
    expect(
      edgeExists(
        graph,
        (edge) =>
          edge.source === innerLoopNode.id &&
          edge.target === outerElseNode.id &&
          edge.label === "else",
      ),
    ).toBe(true);
    expect(thenAnchor).toBeDefined();
    expect(
      edgeExists(
        graph,
        (edge) =>
          edge.source === thenAnchor.id &&
          findNodeByLine(graph, 7)?.id === edge.target &&
          edge.label === "j === 0",
      ),
    ).toBe(true);
    expect(
      edgeExists(
        graph,
        (edge) =>
          edge.source === thenAnchor.id &&
          findNodeByLine(graph, 9)?.id === edge.target &&
          edge.label === "else",
      ),
    ).toBe(true);
    expect(
      edgeExists(
        graph,
        (edge) =>
          edge.source === innerLoopNode.id &&
          [7, 9].includes(graph.nodes.find((node) => node.id === edge.target)?.data?.line),
      ),
    ).toBe(false);
  });

  test("highlighted cause lines reveal every enclosing loop", () => {
    const source = `let x = 0;

for (let i = 0; i < 3; i++) {
  for (let j = 0; j < 2; j++) {
    if (i === 0) {
      if (j === 0) {
        x = "origin";
      } else {
        x = true;
      }
    } else {
      x = i + j;
    }
  }
}

let result = x + 1;`;
    const result = runSource(source);

    expect(
      [...findEnclosingLoopLines(result.typeFlows.x, new Set([7]))].sort(
        (a, b) => a - b,
      ),
    ).toEqual([3, 4]);
    expect(
      [...findEnclosingLoopLines(result.typeFlows.x, new Set([12]))].sort(
        (a, b) => a - b,
      ),
    ).toEqual([3, 4]);
    expect(
      [...findEnclosingLoopLines(result.typeFlows.x, new Set([1]))],
    ).toEqual([]);
  });
});
