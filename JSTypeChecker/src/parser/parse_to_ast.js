import * as acorn from "acorn";
import { Program } from "../ast/program.js";
import {
  VarDeclaration,
  Assignment,
  FunctionDeclaration,
  ReturnStatement,
  IfStatement,
  WhileStatement,
  ForStatement,
  ExpressionStatement,
  TryStatement,
  ClassDeclaration,
} from "../ast/statements.js";
import {
  BinaryExpr,
  UnaryExpr,
  TypeofExpr,
  CallExpr,
  MemberExpr,
  Identifier,
  NumberLiteral,
  StringLiteral,
  BooleanLiteral,
  NullLiteral,
  UndefinedLiteral,
  ArrayLiteral,
  ObjectLiteral,
  ArrowFunction,
  TernaryExpr,
  NewExpr,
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

// ── Helpers ─────────────────────────────────────────────────────────────

/**
 * Extract all binding names from a parameter (handles destructuring patterns).
 * Returns an array of name strings.
 */
function extractParamNames(param) {
  if (param.type === "ObjectPattern") {
    return param.properties.flatMap((prop) => {
      if (prop.type === "RestElement") return extractParamNames(prop.argument);
      return extractParamNames(prop.value);
    });
  }
  if (param.type === "ArrayPattern") {
    return param.elements
      .filter(Boolean)
      .flatMap((el) => extractParamNames(el));
  }
  if (param.type === "AssignmentPattern") return extractParamNames(param.left);
  if (param.type === "RestElement") return extractParamNames(param.argument);
  return [param.name];
}

function convertNode(node) {
  if (!node) return null;
  const converter = converters[node.type];
  if (!converter) {
    // Gracefully handle unsupported node types as a null literal
    return new Identifier("_unsupported", node.loc ? node.loc.start.line : 0);
  }
  return converter(node);
}

function convertBlockBody(node) {
  if (node.type === "BlockStatement") {
    return node.body.map(convertNode);
  }
  return [convertNode(node)];
}

// ── Statement converters ────────────────────────────────────────────────

function convertProgram(node) {
  const statements = node.body.map(convertNode);
  return new Program(statements);
}

function convertVariableDeclaration(node) {
  const results = [];
  for (const decl of node.declarations) {
    const line = node.loc.start.line;
    if (decl.id.type === "ObjectPattern") {
      const init = decl.init ? convertNode(decl.init) : null;
      for (const prop of decl.id.properties) {
        if (prop.type === "RestElement") {
          const names = extractParamNames(prop.argument);
          for (const name of names) {
            results.push(new VarDeclaration(node.kind, name, null, line));
          }
        } else {
          const key = prop.key.name || prop.key.value || "_computed";
          const names = extractParamNames(prop.value);
          for (const name of names) {
            const memberInit = init ? new MemberExpr(init, key, line) : null;
            results.push(new VarDeclaration(node.kind, name, memberInit, line));
          }
        }
      }
    } else if (decl.id.type === "ArrayPattern") {
      const names = extractParamNames(decl.id);
      for (const name of names) {
        results.push(new VarDeclaration(node.kind, name, null, line));
      }
    } else {
      results.push(
        new VarDeclaration(
          node.kind,
          decl.id.name,
          decl.init ? convertNode(decl.init) : null,
          line,
        ),
      );
    }
  }
  return results.length === 1 ? results[0] : results;
}

function convertExpressionStatement(node) {
  return new ExpressionStatement(
    convertNode(node.expression),
    node.loc.start.line,
  );
}

function convertFunctionDeclaration(node) {
  const params = node.params.flatMap(extractParamNames);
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
  return new WhileStatement(
    convertNode(node.test),
    convertBlockBody(node.body),
    node.loc.start.line,
  );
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
  return new ForStatement(
    init,
    node.test ? convertNode(node.test) : null,
    node.update ? convertNode(node.update) : null,
    convertBlockBody(node.body),
    node.loc.start.line,
  );
}

function convertForInStatement(node) {
  let init = null;
  if (node.left.type === "VariableDeclaration") {
    init = convertVariableDeclaration(node.left);
  } else {
    init = convertNode(node.left);
  }
  return new ForStatement(
    init,
    convertNode(node.right),
    null,
    convertBlockBody(node.body),
    node.loc.start.line,
  );
}

function convertTryStatement(node) {
  const block = node.block.body.map(convertNode);
  let handler = null;
  if (node.handler) {
    handler = {
      param: node.handler.param ? node.handler.param.name : null,
      body: node.handler.body.body.map(convertNode),
    };
  }
  const finalizer = node.finalizer
    ? node.finalizer.body.map(convertNode)
    : null;
  return new TryStatement(block, handler, finalizer, node.loc.start.line);
}

function convertClassDeclaration(node) {
  const ctor = node.body.body.find((m) => m.kind === "constructor");
  const params = ctor ? ctor.value.params.flatMap(extractParamNames) : [];
  const body = ctor ? convertBlockBody(ctor.value.body) : [];

  const methods = node.body.body
    .filter((m) => m.kind !== "constructor")
    .map((m) => ({
      name: m.key.name || m.key.value,
      params: m.value.params.flatMap(extractParamNames),
      body: convertBlockBody(m.value.body),
    }));

  return new ClassDeclaration(node.id.name, params, body, methods, node.loc.start.line);
}

function convertSwitchStatement(node) {
  // Flatten all case bodies into an if-else chain for type checking
  const condition = convertNode(node.discriminant);
  const stmts = [];
  for (const c of node.cases) {
    for (const s of c.consequent) {
      stmts.push(convertNode(s));
    }
  }
  // Visit all case bodies as sequential statements in a block
  return new IfStatement(condition, stmts, null, node.loc.start.line);
}

// Pass-through statements (no type significance)
function convertEmptyStatement(node) {
  return new ExpressionStatement(
    new UndefinedLiteral(node.loc.start.line),
    node.loc.start.line,
  );
}

function convertBreakStatement(node) {
  return new ExpressionStatement(
    new UndefinedLiteral(node.loc.start.line),
    node.loc.start.line,
  );
}

function convertContinueStatement(node) {
  return new ExpressionStatement(
    new UndefinedLiteral(node.loc.start.line),
    node.loc.start.line,
  );
}

function convertThrowStatement(node) {
  return new ExpressionStatement(
    convertNode(node.argument),
    node.loc.start.line,
  );
}

// ── Expression converters ───────────────────────────────────────────────

function convertAssignmentExpression(node) {
  const target = convertNode(node.left);
  if (node.operator === "=") {
    return new Assignment(target, convertNode(node.right), node.loc.start.line);
  }
  // Compound assignment: +=, -=, *=, /=, etc.
  // Desugar x += y → Assignment(x, BinaryExpr(+, x, y))
  const op = node.operator.slice(0, -1); // '+=' → '+'
  const targetForRead = convertNode(node.left);
  const binary = new BinaryExpr(
    op,
    targetForRead,
    convertNode(node.right),
    node.loc.start.line,
  );
  return new Assignment(target, binary, node.loc.start.line);
}

function convertUpdateExpression(node) {
  // i++ / i-- / ++i / --i → Assignment(i, BinaryExpr(+/-, i, 1))
  const target = convertNode(node.argument);
  const targetForRead = convertNode(node.argument);
  const one = new NumberLiteral(1, node.loc.start.line);
  const op = node.operator === "++" ? "+" : "-";
  const binary = new BinaryExpr(op, targetForRead, one, node.loc.start.line);
  return new Assignment(target, binary, node.loc.start.line);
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

function convertNewExpression(node) {
  return new NewExpr(
    convertNode(node.callee),
    node.arguments.map(convertNode),
    node.loc.start.line,
  );
}

function convertMemberExpression(node) {
  if (node.computed) {
    // b['hp'] or b[0] — property is an expression
    const prop =
      node.property.type === "Literal"
        ? String(node.property.value)
        : "_computed";
    return new MemberExpr(convertNode(node.object), prop, node.loc.start.line);
  }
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
  if (node.regex) {
    // RegExp literal — treat as object
    return new Identifier("_regex", line);
  }
  switch (typeof node.value) {
    case "number":
      return new NumberLiteral(node.value, line);
    case "string":
      return new StringLiteral(node.value, line);
    case "boolean":
      return new BooleanLiteral(node.value, line);
    default:
      return new Identifier("_unsupported", line);
  }
}

function convertArrayExpression(node) {
  const elements = node.elements.map((el) =>
    el ? convertNode(el) : new UndefinedLiteral(node.loc.start.line),
  );
  return new ArrayLiteral(elements, node.loc.start.line);
}

function convertObjectExpression(node) {
  const properties = node.properties.map((prop) => {
    if (prop.type === "SpreadElement") {
      return ["_spread", convertNode(prop.argument)];
    }
    const key = prop.key.name || prop.key.value || "_computed";
    const value = convertNode(prop.value);
    return [key, value];
  });
  return new ObjectLiteral(properties, node.loc.start.line);
}

function convertArrowFunctionExpression(node) {
  const params = node.params.flatMap(extractParamNames);
  let body;
  if (node.body.type === "BlockStatement") {
    body = node.body.body.map(convertNode);
  } else {
    body = convertNode(node.body);
  }
  return new ArrowFunction(params, body, node.loc.start.line);
}

function convertFunctionExpression(node) {
  const params = node.params.flatMap(extractParamNames);
  const body = node.body.body.map(convertNode);
  return new ArrowFunction(params, body, node.loc.start.line);
}

function convertClassExpression(node) {
  const ctor = node.body.body.find((m) => m.kind === "constructor");
  const params = ctor ? ctor.value.params.flatMap(extractParamNames) : [];
  const body = ctor ? convertBlockBody(ctor.value.body) : [];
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

function convertTemplateLiteral(node) {
  return new StringLiteral("", node.loc.start.line);
}

function convertTaggedTemplateExpression(node) {
  return new CallExpr(
    convertNode(node.tag),
    [new StringLiteral("", node.loc.start.line)],
    node.loc.start.line,
  );
}

function convertSequenceExpression(node) {
  // (a, b, c) — evaluate all, return last
  const last = node.expressions[node.expressions.length - 1];
  return convertNode(last);
}

function convertThisExpression(node) {
  return new Identifier("this", node.loc.start.line);
}

function convertSpreadElement(node) {
  return convertNode(node.argument);
}

// ── Additional converters ────────────────────────────────────────────────

function convertDoWhileStatement(node) {
  return new WhileStatement(
    convertNode(node.test),
    convertBlockBody(node.body),
    node.loc.start.line,
  );
}

function convertChainExpression(node) {
  // Unwrap optional chaining — inner expression is MemberExpression/CallExpression
  return convertNode(node.expression);
}

function convertAwaitExpression(node) {
  // Pass through the argument — we don't track Promise types
  return convertNode(node.argument);
}

function convertDebuggerStatement(node) {
  return new ExpressionStatement(
    new UndefinedLiteral(node.loc.start.line),
    node.loc.start.line,
  );
}

function convertLabeledStatement(node) {
  return convertNode(node.body);
}

function convertObjectPattern(node) {
  // Used in destructuring assignments — return placeholder
  return new Identifier("_destructured", node.loc.start.line);
}

function convertArrayPattern(node) {
  // Used in destructuring assignments — return placeholder
  return new Identifier("_destructured", node.loc.start.line);
}

// ── Converter registry ──────────────────────────────────────────────────

const converters = {
  // Statements
  Program: convertProgram,
  VariableDeclaration: convertVariableDeclaration,
  ExpressionStatement: convertExpressionStatement,
  FunctionDeclaration: convertFunctionDeclaration,
  ReturnStatement: convertReturnStatement,
  IfStatement: convertIfStatement,
  WhileStatement: convertWhileStatement,
  DoWhileStatement: convertDoWhileStatement,
  ForStatement: convertForStatement,
  ForInStatement: convertForInStatement,
  ForOfStatement: convertForInStatement,
  TryStatement: convertTryStatement,
  ClassDeclaration: convertClassDeclaration,
  SwitchStatement: convertSwitchStatement,
  EmptyStatement: convertEmptyStatement,
  BreakStatement: convertBreakStatement,
  ContinueStatement: convertContinueStatement,
  ThrowStatement: convertThrowStatement,
  DebuggerStatement: convertDebuggerStatement,
  LabeledStatement: convertLabeledStatement,

  // Expressions
  AssignmentExpression: convertAssignmentExpression,
  UpdateExpression: convertUpdateExpression,
  BinaryExpression: convertBinaryExpression,
  LogicalExpression: convertLogicalExpression,
  UnaryExpression: convertUnaryExpression,
  CallExpression: convertCallExpression,
  NewExpression: convertNewExpression,
  MemberExpression: convertMemberExpression,
  ChainExpression: convertChainExpression,
  AwaitExpression: convertAwaitExpression,
  Identifier: convertIdentifier,
  Literal: convertLiteral,
  ArrayExpression: convertArrayExpression,
  ObjectExpression: convertObjectExpression,
  ArrowFunctionExpression: convertArrowFunctionExpression,
  FunctionExpression: convertFunctionExpression,
  ClassExpression: convertClassExpression,
  ConditionalExpression: convertConditionalExpression,
  TemplateLiteral: convertTemplateLiteral,
  TaggedTemplateExpression: convertTaggedTemplateExpression,
  SequenceExpression: convertSequenceExpression,
  ThisExpression: convertThisExpression,
  SpreadElement: convertSpreadElement,
  ObjectPattern: convertObjectPattern,
  ArrayPattern: convertArrayPattern,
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
