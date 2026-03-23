import { Visitor } from "../libs/visitor.js";
import {
  AnalysisResult, TypeCheckError, TypeEnvironment, TypeInfo,
  NUMBER, STRING, BOOLEAN, NULL, UNDEFINED, ANY, VOID,
  mergeTypes, getKinds, typesMatch,
} from "./program.js";

/**
 * Visitor that walks the AST and performs type inference/checking.
 */
export class TypeChecker extends Visitor {
  constructor() {
    super();
    this.result = new AnalysisResult();
    this.currentReturnType = null;
    this.inFunctionScope = false;
  }

  check(program) {
    const globalEnv = new TypeEnvironment();
    this._defineBuiltins(globalEnv);
    this.visit(program, globalEnv);
    return this.result;
  }

  _defineBuiltins(env) {
    const func = (paramTypes, returnType) =>
      new TypeInfo({ kind: "function", paramTypes, returnType });

    // Global functions
    env.define("prompt", func([STRING], STRING));
    env.define("alert", func([ANY], UNDEFINED));
    env.define("parseInt", func([STRING], NUMBER));
    env.define("parseFloat", func([STRING], NUMBER));
    env.define("isNaN", func([ANY], BOOLEAN));
    env.define("isFinite", func([ANY], BOOLEAN));

    // console
    env.define("console", new TypeInfo({ kind: "object", properties: {
      log: func([ANY], UNDEFINED),
      error: func([ANY], UNDEFINED),
      warn: func([ANY], UNDEFINED),
      info: func([ANY], UNDEFINED),
    }}));

    // Math
    env.define("Math", new TypeInfo({ kind: "object", properties: {
      PI: NUMBER, E: NUMBER,
      floor: func([NUMBER], NUMBER),
      ceil: func([NUMBER], NUMBER),
      round: func([NUMBER], NUMBER),
      random: func([], NUMBER),
      abs: func([NUMBER], NUMBER),
      max: func([NUMBER, NUMBER], NUMBER),
      min: func([NUMBER, NUMBER], NUMBER),
      sqrt: func([NUMBER], NUMBER),
      pow: func([NUMBER, NUMBER], NUMBER),
    }}));

    // JSON
    env.define("JSON", new TypeInfo({ kind: "object", properties: {
      stringify: func([ANY], STRING),
      parse: func([STRING], ANY),
    }}));

    // Constructors
    env.define("Array", func([], new TypeInfo({ kind: "array", elementType: ANY })));
    env.define("Object", func([], new TypeInfo({ kind: "object" })));
    env.define("Date", func([], new TypeInfo({ kind: "object" })));
    env.define("RegExp", func([STRING], new TypeInfo({ kind: "object" })));
    env.define("Error", func([STRING], new TypeInfo({ kind: "object" })));
    env.define("Map", func([], new TypeInfo({ kind: "object" })));
    env.define("Set", func([], new TypeInfo({ kind: "object" })));
    env.define("String", func([ANY], STRING));
    env.define("Number", func([ANY], NUMBER));
    env.define("Boolean", func([ANY], BOOLEAN));
  }

  /**
   * Record a type-flow entry for a global variable.
   */
  _recordTypeFlow(name, line, type, env) {
    if (env.isDefinedInRoot(name)) {
      if (!this.result.typeFlows[name]) {
        this.result.typeFlows[name] = [];
      }
      this.result.typeFlows[name].push({ line, type: String(type) });
    }
  }

  /**
   * Report a type mismatch. Error if in global context, warning if in function.
   */
  _reportMismatch(message, line) {
    if (this.inFunctionScope) {
      this.result.warnings.push(`${message} at line ${line}`);
    } else {
      this.result.errors.push(new TypeCheckError(message, line));
    }
  }

  // --- Statement visitors ---

  visitProgram(node, param) {
    for (const stmt of node.statements) {
      if (Array.isArray(stmt)) {
        stmt.forEach(s => this.visit(s, param));
      } else {
        this.visit(stmt, param);
      }
    }
  }

  visitVarDeclaration(node, param) {
    let type = UNDEFINED;
    if (node.init) {
      type = this.visit(node.init, param) || UNDEFINED;
    }
    param.define(node.name, type, node.kind === "const");
    this._recordTypeFlow(node.name, node.line, type, param);
  }

  visitAssignment(node, param) {
    const valueType = this.visit(node.value, param) || ANY;

    if (node.target.name) {
      const existing = param.lookup(node.target.name);
      if (!existing) {
        // Implicit global — define in the root scope (matches JS non-strict behavior)
        let root = param;
        while (root.parent) root = root.parent;
        root.define(node.target.name, valueType);
      } else {
        const success = param.assign(node.target.name, valueType);
        if (!success) {
          this.result.errors.push(
            new TypeCheckError(`Cannot assign to const ${node.target.name}`, node.line)
          );
        }
      }
      this._recordTypeFlow(node.target.name, node.line, valueType, param);
    }

    return valueType;
  }

  visitFunctionDeclaration(node, param) {
    const funcEnv = param.childScope();
    const paramTypes = node.params.map(() => ANY);
    for (const p of node.params) {
      funcEnv.define(p, ANY);
    }

    const prevReturn = this.currentReturnType;
    const prevInFunc = this.inFunctionScope;
    this.currentReturnType = VOID;
    this.inFunctionScope = true;

    for (const stmt of node.body) {
      this.visit(stmt, funcEnv);
    }

    const returnType = this.currentReturnType;
    this.currentReturnType = prevReturn;
    this.inFunctionScope = prevInFunc;

    const funcType = new TypeInfo({
      kind: "function",
      paramTypes,
      returnType,
    });
    param.define(node.name, funcType);
  }

  visitReturnStatement(node, param) {
    if (node.value) {
      const type = this.visit(node.value, param) || UNDEFINED;
      this.currentReturnType = type;
      return type;
    }
    this.currentReturnType = UNDEFINED;
    return UNDEFINED;
  }

  visitIfStatement(node, param) {
    this.visit(node.condition, param);

    // Snapshot bindings before branches
    const before = param.snapshotChain();

    // Visit then-branch
    const thenEnv = param.childScope();
    for (const stmt of node.thenBlock) {
      this.visit(stmt, thenEnv);
    }
    const afterThen = param.allBindings();

    // Restore to pre-branch state
    param.restoreChain(before);

    // Visit else-branch (if present)
    if (node.elseBlock) {
      const elseEnv = param.childScope();
      for (const stmt of node.elseBlock) {
        this.visit(stmt, elseEnv);
      }
    }
    const afterElse = param.allBindings();

    // Merge types for variables that differ between branches
    for (const name of Object.keys(afterThen)) {
      const thenType = afterThen[name];
      const elseType = afterElse[name];
      if (thenType && elseType && thenType !== elseType) {
        param.setType(name, mergeTypes(thenType, elseType));
      }
    }
  }

  visitWhileStatement(node, param) {
    this.visit(node.condition, param);

    const before = param.snapshotChain();
    const beforeBindings = param.allBindings();

    const bodyEnv = param.childScope();
    for (const stmt of node.body) {
      this.visit(stmt, bodyEnv);
    }
    const afterBody = param.allBindings();

    // Restore and merge: loop may execute 0 or more times
    param.restoreChain(before);
    for (const name of Object.keys(afterBody)) {
      const beforeType = beforeBindings[name];
      const afterType = afterBody[name];
      if (beforeType && afterType && beforeType !== afterType) {
        param.setType(name, mergeTypes(beforeType, afterType));
      }
    }
  }

  visitForStatement(node, param) {
    const forEnv = param.childScope();
    if (node.init) {
      this.visit(node.init, forEnv);
    }
    if (node.condition) {
      this.visit(node.condition, forEnv);
    }
    if (node.update) {
      this.visit(node.update, forEnv);
    }

    const before = forEnv.snapshotChain();
    const beforeBindings = forEnv.allBindings();

    const bodyEnv = forEnv.childScope();
    for (const stmt of node.body) {
      this.visit(stmt, bodyEnv);
    }
    const afterBody = forEnv.allBindings();

    // Restore and merge: loop may execute 0 or more times
    forEnv.restoreChain(before);
    for (const name of Object.keys(afterBody)) {
      const beforeType = beforeBindings[name];
      const afterType = afterBody[name];
      if (beforeType && afterType && beforeType !== afterType) {
        forEnv.setType(name, mergeTypes(beforeType, afterType));
      }
    }
  }

  visitTryStatement(node, param) {
    for (const stmt of node.block) {
      this.visit(stmt, param);
    }
    if (node.handler) {
      const catchEnv = param.childScope();
      if (node.handler.param) {
        catchEnv.define(node.handler.param, ANY);
      }
      for (const stmt of node.handler.body) {
        this.visit(stmt, catchEnv);
      }
    }
    if (node.finalizer) {
      for (const stmt of node.finalizer) {
        this.visit(stmt, param);
      }
    }
  }

  visitExpressionStatement(node, param) {
    return this.visit(node.expression, param);
  }

  // --- Expression visitors ---

  visitBinaryExpr(node, param) {
    const leftType = this.visit(node.left, param) || ANY;
    const rightType = this.visit(node.right, param) || ANY;

    // Check for type mismatch on any binary op
    if (!typesMatch(leftType, rightType)) {
      this._reportMismatch(
        `Type mismatch in '${node.op}': ${leftType} ${node.op} ${rightType}`,
        node.line
      );
    }

    // Determine return type based on operator category

    // String concatenation with +
    if (node.op === "+") {
      const leftKinds = getKinds(leftType);
      const rightKinds = getKinds(rightType);
      if (leftKinds.includes("string") || rightKinds.includes("string")) {
        return STRING;
      }
      if (leftKinds.every(k => k === "number" || k === "any") &&
          rightKinds.every(k => k === "number" || k === "any")) {
        return NUMBER;
      }
      return mergeTypes(leftType, rightType);
    }

    // Arithmetic
    if (["-", "*", "/", "%"].includes(node.op)) {
      return NUMBER;
    }

    // Bitwise
    if (["|", "^", "&", "<<", ">>", ">>>"].includes(node.op)) {
      return NUMBER;
    }

    // Comparison / relational / equality
    if (["===", "!==", "==", "!=", "<", ">", "<=", ">=",
         "in", "instanceof"].includes(node.op)) {
      return BOOLEAN;
    }

    // Logical
    if (node.op === "&&" || node.op === "||") {
      return mergeTypes(leftType, rightType);
    }

    return ANY;
  }

  visitUnaryExpr(node, param) {
    const operandType = this.visit(node.operand, param) || ANY;

    if (node.op === "!") {
      return BOOLEAN;
    }
    if (node.op === "-") {
      if (operandType.kind !== "number" && operandType.kind !== "any") {
        this._reportMismatch(
          `Operand of unary '-' must be number, got ${operandType}`,
          node.line
        );
      }
      return NUMBER;
    }
    return ANY;
  }

  visitCallExpr(node, param) {
    const calleeType = this.visit(node.callee, param) || ANY;
    for (const arg of node.args) {
      this.visit(arg, param);
    }

    if (calleeType.kind === "function") {
      return calleeType.returnType || ANY;
    }
    if (calleeType.kind !== "any") {
      this.result.errors.push(
        new TypeCheckError(`${calleeType} is not callable`, node.line)
      );
    }
    return ANY;
  }

  visitNewExpr(node, param) {
    const calleeType = this.visit(node.callee, param) || ANY;
    for (const arg of node.args) {
      this.visit(arg, param);
    }
    return new TypeInfo({ kind: "object" });
  }

  visitMemberExpr(node, param) {
    const objType = this.visit(node.object, param) || ANY;
    if (objType.kind === "object" && objType.properties) {
      return objType.properties[node.property] || ANY;
    }
    return ANY;
  }

  visitIdentifier(node, param) {
    const type = param.lookup(node.name);
    if (!type) {
      this.result.errors.push(
        new TypeCheckError(`Undefined variable ${node.name}`, node.line)
      );
      return ANY;
    }
    return type;
  }

  visitNumberLiteral(node, param) {
    return NUMBER;
  }

  visitStringLiteral(node, param) {
    return STRING;
  }

  visitBooleanLiteral(node, param) {
    return BOOLEAN;
  }

  visitNullLiteral(node, param) {
    return NULL;
  }

  visitUndefinedLiteral(node, param) {
    return UNDEFINED;
  }

  visitArrayLiteral(node, param) {
    if (node.elements.length === 0) {
      return new TypeInfo({ kind: "array", elementType: ANY });
    }
    const elementTypes = node.elements.map(el => this.visit(el, param) || ANY);
    const firstKind = elementTypes[0].kind;
    const allSame = elementTypes.every(t => t.kind === firstKind);
    if (!allSame) {
      this.result.warnings.push(
        `Mixed element types in array at line ${node.line}`
      );
    }
    return new TypeInfo({ kind: "array", elementType: elementTypes[0] });
  }

  visitObjectLiteral(node, param) {
    const properties = {};
    for (const [key, valueNode] of node.properties) {
      properties[key] = this.visit(valueNode, param) || ANY;
    }
    return new TypeInfo({ kind: "object", properties });
  }

  visitArrowFunction(node, param) {
    const funcEnv = param.childScope();
    const paramTypes = node.params.map(() => ANY);
    for (const p of node.params) {
      funcEnv.define(p, ANY);
    }

    const prevReturn = this.currentReturnType;
    const prevInFunc = this.inFunctionScope;
    this.currentReturnType = VOID;
    this.inFunctionScope = true;

    if (Array.isArray(node.body)) {
      for (const stmt of node.body) {
        this.visit(stmt, funcEnv);
      }
    } else {
      // Expression body
      this.currentReturnType = this.visit(node.body, funcEnv) || UNDEFINED;
    }

    const returnType = this.currentReturnType;
    this.currentReturnType = prevReturn;
    this.inFunctionScope = prevInFunc;

    return new TypeInfo({
      kind: "function",
      paramTypes,
      returnType,
    });
  }

  visitTernaryExpr(node, param) {
    this.visit(node.condition, param);
    const consequentType = this.visit(node.consequent, param) || ANY;
    const alternateType = this.visit(node.alternate, param) || ANY;
    return mergeTypes(consequentType, alternateType);
  }

  visitTypeofExpr(node, param) {
    this.visit(node.operand, param);
    return STRING;
  }
}
