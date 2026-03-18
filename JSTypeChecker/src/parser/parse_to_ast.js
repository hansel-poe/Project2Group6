import * as acorn from "acorn";
import { Program } from "../ast/program.js";
import {
  VarDeclaration, Assignment, FunctionDeclaration, ReturnStatement,
  IfStatement, WhileStatement, ForStatement, ExpressionStatement,
} from "../ast/statements.js";
import {
  BinaryExpr, UnaryExpr, TypeofExpr, CallExpr, MemberExpr,
  Identifier, NumberLiteral, StringLiteral, BooleanLiteral,
  NullLiteral, UndefinedLiteral, ArrayLiteral, ObjectLiteral,
  ArrowFunction, TernaryExpr,
} from "../ast/expressions.js";

/**
 * Raised when the source contains syntax errors.
 */
export class JSSyntaxError extends Error {
  constructor(errors) {
    super(errors.join("\n"));
    this.errors = errors;
  }
}

// ── ESTree → Custom AST converters ──────────────────────────────────────

function convertNode(node) {
  if (!node) return null;
  const converter = converters[node.type];
  if (!converter) {
    throw new Error(`Unsupported ESTree node type: ${node.type}`);
  }
  return converter(node);
}

function convertProgram(node) {
  const statements = node.body.map(convertNode);
  return new Program(statements);
}

function convertVariableDeclaration(node) {
  // Each VariableDeclaration can have multiple declarators; we flatten them.
  const results = [];
  for (const decl of node.declarations) {
    results.push(new VarDeclaration(
      node.kind,
      decl.id.name,
      decl.init ? convertNode(decl.init) : null,
      node.loc.start.line,
    ));
  }
  // If there's only one declarator, return it directly (common case)
  return results.length === 1 ? results[0] : results;
}

function convertExpressionStatement(node) {
  return new ExpressionStatement(
    convertNode(node.expression),
    node.loc.start.line,
  );
}

function convertFunctionDeclaration(node) {
  const params = node.params.map((p) => p.name);
  const body = convertBlockBody(node.body);
  return new FunctionDeclaration(
    node.id.name,
    params,
    body,
    node.loc.start.line,
  );
}

function convertReturnStatement(node) {
  return new ReturnStatement(
    node.argument ? convertNode(node.argument) : null,
    node.loc.start.line,
  );
}

function convertIfStatement(node) {
  const condition = convertNode(node.test);
  const thenBlock = convertBlockBody(node.consequent);
  const elseBlock = node.alternate ? convertBlockBody(node.alternate) : null;
  return new IfStatement(condition, thenBlock, elseBlock, node.loc.start.line);
}

function convertWhileStatement(node) {
  const condition = convertNode(node.test);
  const body = convertBlockBody(node.body);
  return new WhileStatement(condition, body, node.loc.start.line);
}

function convertForStatement(node) {
  let init = null;
  if (node.init) {
    if (node.init.type === "VariableDeclaration") {
      init = convertVariableDeclaration(node.init);
    } else {
      init = convertNode(node.init);
    }
  }
  const condition = node.test ? convertNode(node.test) : null;
  const update = node.update ? convertNode(node.update) : null;
  const body = convertBlockBody(node.body);
  return new ForStatement(init, condition, update, body, node.loc.start.line);
}

function convertBlockBody(node) {
  if (node.type === "BlockStatement") {
    return node.body.map(convertNode);
  }
  // Single statement (e.g., if without braces)
  return [convertNode(node)];
}

function convertAssignmentExpression(node) {
  return new Assignment(
    convertNode(node.left),
    convertNode(node.right),
    node.loc.start.line,
  );
}

function convertBinaryExpression(node) {
  return new BinaryExpr(
    node.operator,
    convertNode(node.left),
    convertNode(node.right),
    node.loc.start.line,
  );
}

function convertLogicalExpression(node) {
  return new BinaryExpr(
    node.operator,
    convertNode(node.left),
    convertNode(node.right),
    node.loc.start.line,
  );
}

function convertUnaryExpression(node) {
  const operand = convertNode(node.argument);
  if (node.operator === "typeof") {
    return new TypeofExpr(operand, node.loc.start.line);
  }
  return new UnaryExpr(node.operator, operand, node.loc.start.line);
}

function convertCallExpression(node) {
  return new CallExpr(
    convertNode(node.callee),
    node.arguments.map(convertNode),
    node.loc.start.line,
  );
}

function convertMemberExpression(node) {
  return new MemberExpr(
    convertNode(node.object),
    node.property.name || node.property.value,
    node.loc.start.line,
  );
}

function convertIdentifier(node) {
  if (node.name === "undefined") {
    return new UndefinedLiteral(node.loc.start.line);
  }
  return new Identifier(node.name, node.loc.start.line);
}

function convertLiteral(node) {
  const line = node.loc.start.line;
  if (node.value === null) {
    return new NullLiteral(line);
  }
  switch (typeof node.value) {
    case "number":
      return new NumberLiteral(node.value, line);
    case "string":
      return new StringLiteral(node.value, line);
    case "boolean":
      return new BooleanLiteral(node.value, line);
    default:
      throw new Error(`Unsupported literal type: ${typeof node.value}`);
  }
}

function convertArrayExpression(node) {
  return new ArrayLiteral(
    node.elements.map(convertNode),
    node.loc.start.line,
  );
}

function convertObjectExpression(node) {
  const properties = node.properties.map((prop) => {
    const key = prop.key.name || prop.key.value;
    const value = convertNode(prop.value);
    return [key, value];
  });
  return new ObjectLiteral(properties, node.loc.start.line);
}

function convertArrowFunctionExpression(node) {
  const params = node.params.map((p) => p.name);
  let body;
  if (node.body.type === "BlockStatement") {
    body = node.body.body.map(convertNode);
  } else {
    // Expression body
    body = convertNode(node.body);
  }
  return new ArrowFunction(params, body, node.loc.start.line);
}

function convertConditionalExpression(node) {
  return new TernaryExpr(
    convertNode(node.test),
    convertNode(node.consequent),
    convertNode(node.alternate),
    node.loc.start.line,
  );
}

const converters = {
  Program: convertProgram,
  VariableDeclaration: convertVariableDeclaration,
  ExpressionStatement: convertExpressionStatement,
  FunctionDeclaration: convertFunctionDeclaration,
  ReturnStatement: convertReturnStatement,
  IfStatement: convertIfStatement,
  WhileStatement: convertWhileStatement,
  ForStatement: convertForStatement,
  AssignmentExpression: convertAssignmentExpression,
  BinaryExpression: convertBinaryExpression,
  LogicalExpression: convertLogicalExpression,
  UnaryExpression: convertUnaryExpression,
  CallExpression: convertCallExpression,
  MemberExpression: convertMemberExpression,
  Identifier: convertIdentifier,
  Literal: convertLiteral,
  ArrayExpression: convertArrayExpression,
  ObjectExpression: convertObjectExpression,
  ArrowFunctionExpression: convertArrowFunctionExpression,
  ConditionalExpression: convertConditionalExpression,
};

// ── Public API ──────────────────────────────────────────────────────────

/**
 * Parse JavaScript source code into a Program AST.
 */
export function parse(source) {
  let estree;
  try {
    estree = acorn.parse(source, {
      ecmaVersion: "latest",
      sourceType: "script",
      locations: true,
    });
  } catch (e) {
    const msg = e.message || String(e);
    throw new JSSyntaxError([msg]);
  }
  return convertNode(estree);
}
