import { Visitor } from "../libs/visitor.js";
import {
  AnalysisResult,
  TypeCheckError,
  TypeEnvironment,
  TypeInfo,
  NUMBER,
  STRING,
  BOOLEAN,
  NULL,
  UNDEFINED,
  ANY,
  VOID,
  mergeTypes,
  getKinds,
  typesMatch,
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
    this.loopDepth = 0;
    this.currentLoopLine = null;
    this.currentBranchContext = null;
    this._reanalysisGuard = new Set();
  }

  /**
   * Save analysis state before re-analysis (to suppress duplicate errors/flows).
   */
  _beginReanalysis() {
    const saved = {
      errors: this.result.errors,
      warnings: this.result.warnings,
      typeFlows: this.result.typeFlows,
    };
    this.result.errors = [];
    this.result.warnings = [];
    this.result.typeFlows = {};
    return saved;
  }

  _endReanalysis(saved) {
    // Capture errors found during re-analysis before restoring
    const reanalysisErrors = this.result.errors;

    // Restore original state (discard body-internal errors/warnings/flows)
    this.result.errors = saved.errors;
    this.result.warnings = saved.warnings;
    this.result.typeFlows = saved.typeFlows;

    return reanalysisErrors;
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
    env.define(
      "console",
      new TypeInfo({
        kind: "object",
        properties: {
          log: func([ANY], UNDEFINED),
          error: func([ANY], UNDEFINED),
          warn: func([ANY], UNDEFINED),
          info: func([ANY], UNDEFINED),
        },
      }),
    );

    // Math
    env.define(
      "Math",
      new TypeInfo({
        kind: "object",
        properties: {
          PI: NUMBER,
          E: NUMBER,
          floor: func([NUMBER], NUMBER),
          ceil: func([NUMBER], NUMBER),
          round: func([NUMBER], NUMBER),
          random: func([], NUMBER),
          abs: func([NUMBER], NUMBER),
          max: func([NUMBER, NUMBER], NUMBER),
          min: func([NUMBER, NUMBER], NUMBER),
          sqrt: func([NUMBER], NUMBER),
          pow: func([NUMBER, NUMBER], NUMBER),
        },
      }),
    );

    // JSON
    env.define(
      "JSON",
      new TypeInfo({
        kind: "object",
        properties: {
          stringify: func([ANY], STRING),
          parse: func([STRING], ANY),
        },
      }),
    );

    // Constructors
    env.define(
      "Array",
      func([], new TypeInfo({ kind: "array", elementType: ANY })),
    );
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
      const entry = { line, type: String(type) };
      if (this.loopDepth > 0) {
        entry.context = "loop";
        entry.loopLine = this.currentLoopLine;
      }
      if (this.currentBranchContext) {
        entry.branch = this.currentBranchContext.type;
        entry.branchLine = this.currentBranchContext.line;
      }
      this.result.typeFlows[name].push(entry);
    }
  }

  /**
   * Record a merge-point flow entry (after if/else or loop merges).
   * Recorded at the current loop depth so merges inside outer loops
   * are grouped correctly, while loop-own merges (recorded after
   * loopDepth is restored) appear outside the loop block.
   */
  _recordMergeFlow(name, line, mergedType, branches, env) {
    if (env.isDefinedInRoot(name)) {
      if (!this.result.typeFlows[name]) {
        this.result.typeFlows[name] = [];
      }
      const entry = {
        line,
        type: String(mergedType),
        context: "merge",
        branches,
      };
      if (this.loopDepth > 0) {
        entry.loopLine = this.currentLoopLine;
      }
      this.result.typeFlows[name].push(entry);
    }
  }

  /**
   * Report a type mismatch as an error regardless of scope.
   */
  _reportMismatch(message, line) {
    this.result.errors.push(new TypeCheckError(message, line));
  }

  // --- Statement visitors ---

  visitProgram(node, param) {
    for (const stmt of node.statements) {
      if (Array.isArray(stmt)) {
        stmt.forEach((s) => this.visit(s, param));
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

  visitClassDeclaration(node, param) {
    const classEnv = param.childScope();
    const thisType = new TypeInfo({ kind: "object", name: node.name, properties: {} });
    classEnv.define("this", thisType);

    // Define constructor params as ANY
    for (const p of node.constructorParams) {
      classEnv.define(p, ANY);
    }

    // Visit constructor body — assignments to this.prop will populate thisType.properties
    for (const stmt of node.constructorBody) {
      this.visit(stmt, classEnv);
    }

    // Process methods
    for (const method of node.methods) {
      const methodEnv = classEnv.childScope();
      const methodParamTypes = method.params.map(() => ANY);
      for (const p of method.params) {
        methodEnv.define(p, ANY);
      }

      const prevReturn = this.currentReturnType;
      const prevInFunc = this.inFunctionScope;
      this.currentReturnType = VOID;
      this.inFunctionScope = true;

      for (const stmt of method.body) {
        this.visit(stmt, methodEnv);
      }

      const returnType = this.currentReturnType;
      this.currentReturnType = prevReturn;
      this.inFunctionScope = prevInFunc;

      thisType.properties[method.name] = new TypeInfo({
        kind: "function",
        paramTypes: methodParamTypes,
        returnType,
      });
    }

    // Define the class in parent scope
    const classType = new TypeInfo({
      kind: "class",
      name: node.name,
      instanceType: thisType,
    });
    classType.astNode = node;
    param.define(node.name, classType);
  }

  visitAssignment(node, param) {
    const valueType = this.visit(node.value, param) || ANY;

    // Handle this.prop = value (class constructor property tracking)
    if (node.target.object && node.target.object.name === "this" && node.target.property) {
      const thisType = param.lookup("this");
      if (thisType && thisType.kind === "object") {
        if (!thisType.properties) thisType.properties = {};
        thisType.properties[node.target.property] = valueType;
      }
    }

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
            new TypeCheckError(
              `Cannot assign to const ${node.target.name}`,
              node.line,
            ),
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

    // Pre-define with provisional return type so recursive calls resolve
    const funcType = new TypeInfo({ kind: "function", paramTypes, returnType: ANY });
    funcType.astNode = node;
    param.define(node.name, funcType);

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

    // Update provisional type with actual return type
    funcType.returnType = returnType;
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

    // Visit then-branch with branch context
    const prevBranch = this.currentBranchContext;
    this.currentBranchContext = { type: "if-then", line: node.line };

    const thenEnv = param.childScope();
    for (const stmt of node.thenBlock) {
      this.visit(stmt, thenEnv);
    }
    const afterThen = param.allBindings();

    // Restore to pre-branch state
    param.restoreChain(before);

    // Visit else-branch with branch context
    this.currentBranchContext = { type: "if-else", line: node.line };

    if (node.elseBlock) {
      const elseEnv = param.childScope();
      for (const stmt of node.elseBlock) {
        this.visit(stmt, elseEnv);
      }
    }
    const afterElse = param.allBindings();

    // Restore previous branch context
    this.currentBranchContext = prevBranch;

    // Merge types for variables that differ between branches
    for (const name of Object.keys(afterThen)) {
      const thenType = afterThen[name];
      const elseType = afterElse[name];
      if (thenType && elseType && thenType !== elseType) {
        const merged = mergeTypes(thenType, elseType);
        param.setType(name, merged);
        this._recordMergeFlow(
          name,
          node.line,
          merged,
          [
            { label: "if-branch", type: String(thenType) },
            {
              label: node.elseBlock ? "else-branch" : "unchanged",
              type: String(elseType),
            },
          ],
          param,
        );
      }
    }
  }

  visitWhileStatement(node, param) {
    const prevLoopDepth = this.loopDepth;
    const prevLoopLine = this.currentLoopLine;
    this.loopDepth++;
    this.currentLoopLine = node.line;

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
    const mergedVars = [];
    for (const name of Object.keys(afterBody)) {
      const beforeType = beforeBindings[name];
      const afterType = afterBody[name];
      if (beforeType && afterType && beforeType !== afterType) {
        const merged = mergeTypes(beforeType, afterType);
        param.setType(name, merged);
        mergedVars.push({ name, merged, beforeType, afterType });
      }
    }

    // Restore loop depth before recording merges so the merge entry
    // appears outside the loop block in the flow graph
    this.loopDepth = prevLoopDepth;
    this.currentLoopLine = prevLoopLine;

    for (const { name, merged, beforeType, afterType } of mergedVars) {
      this._recordMergeFlow(
        name,
        node.line,
        merged,
        [
          { label: "before loop", type: String(beforeType) },
          { label: "loop body", type: String(afterType) },
        ],
        param,
      );
    }
  }

  visitForStatement(node, param) {
    const prevLoopDepth = this.loopDepth;
    const prevLoopLine = this.currentLoopLine;
    this.loopDepth++;
    this.currentLoopLine = node.line;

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
    const mergedVars = [];
    for (const name of Object.keys(afterBody)) {
      const beforeType = beforeBindings[name];
      const afterType = afterBody[name];
      if (beforeType && afterType && beforeType !== afterType) {
        const merged = mergeTypes(beforeType, afterType);
        forEnv.setType(name, merged);
        mergedVars.push({ name, merged, beforeType, afterType });
      }
    }

    // Restore loop depth before recording merges so the merge entry
    // appears outside the loop block in the flow graph
    this.loopDepth = prevLoopDepth;
    this.currentLoopLine = prevLoopLine;

    for (const { name, merged, beforeType, afterType } of mergedVars) {
      this._recordMergeFlow(
        name,
        node.line,
        merged,
        [
          { label: "before loop", type: String(beforeType) },
          { label: "loop body", type: String(afterType) },
        ],
        param,
      );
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

    // Check for type mismatch on any binary op (skip operators that
    // intentionally take different types on each side)
    if (
      node.op !== "instanceof" &&
      node.op !== "in" &&
      !typesMatch(leftType, rightType)
    ) {
      this._reportMismatch(
        `Type mismatch in '${node.op}': ${leftType} ${node.op} ${rightType}`,
        node.line,
      );
    }

    // Determine return type based on operator category

    // String concatenation with +
    if (node.op === "+") {
      const leftKinds = getKinds(leftType);
      const rightKinds = getKinds(rightType);

      // Both sides are purely string → string
      if (
        leftKinds.every((k) => k === "string") &&
        rightKinds.every((k) => k === "string")
      ) {
        return STRING;
      }
      // Both sides are purely number/any → number
      if (
        leftKinds.every((k) => k === "number" || k === "any") &&
        rightKinds.every((k) => k === "number" || k === "any")
      ) {
        return NUMBER;
      }
      // One side is a union containing string (e.g. string | number + number):
      // if the union resolves to string → string, if number → number.
      // Result is a union of the possible outcomes.
      if (leftKinds.includes("string") || rightKinds.includes("string")) {
        // If either side also includes number, result could be string or number
        if (leftKinds.includes("number") || rightKinds.includes("number")) {
          return mergeTypes(STRING, NUMBER);
        }
        return STRING;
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
    if (
      [
        "===",
        "!==",
        "==",
        "!=",
        "<",
        ">",
        "<=",
        ">=",
        "in",
        "instanceof",
      ].includes(node.op)
    ) {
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
          node.line,
        );
      }
      return NUMBER;
    }
    return ANY;
  }

  visitCallExpr(node, param) {
    const calleeType = this.visit(node.callee, param) || ANY;
    const argTypes = node.args.map((arg) => this.visit(arg, param) || ANY);

    if (calleeType.kind === "function") {
      // Re-analyze function body with concrete argument types for better inference
      if (calleeType.astNode && !this._reanalysisGuard.has(calleeType.astNode)) {
        this._reanalysisGuard.add(calleeType.astNode);
        const saved = this._beginReanalysis();
        let returnType;
        try {
          const funcNode = calleeType.astNode;
          const funcEnv = param.childScope();
          const params = funcNode.params || [];
          for (let i = 0; i < params.length; i++) {
            funcEnv.define(params[i], argTypes[i] || ANY);
          }

          const prevReturn = this.currentReturnType;
          const prevInFunc = this.inFunctionScope;
          this.currentReturnType = VOID;
          this.inFunctionScope = true;

          if (Array.isArray(funcNode.body)) {
            for (const stmt of funcNode.body) {
              this.visit(stmt, funcEnv);
            }
          } else {
            // Arrow function expression body
            this.currentReturnType = this.visit(funcNode.body, funcEnv) || UNDEFINED;
          }

          returnType = this.currentReturnType;
          this.currentReturnType = prevReturn;
          this.inFunctionScope = prevInFunc;
        } finally {
          this._reanalysisGuard.delete(calleeType.astNode);
          const reanalysisErrors = this._endReanalysis(saved);

          // Report errors at the call site, not inside the function body
          if (reanalysisErrors.length > 0) {
            const calleeName = node.callee.name || node.callee.property || "function";
            const argTypeStr = argTypes.map((t) => String(t)).join(", ");
            const key = `Type error in call ${calleeName}(${argTypeStr})@@${node.line}`;
            const alreadyReported = this.result.errors.some(
              (e) => `${e.message}@@${e.line}` === key,
            );
            if (!alreadyReported) {
              this._reportMismatch(
                `Type error in call ${calleeName}(${argTypeStr})`,
                node.line,
              );
            }
          }
        }
        return returnType;
      }
      return calleeType.returnType || ANY;
    }
    if (calleeType.kind !== "any") {
      this.result.errors.push(
        new TypeCheckError(`${calleeType} is not callable`, node.line),
      );
    }
    return ANY;
  }

  visitNewExpr(node, param) {
    const calleeType = this.visit(node.callee, param) || ANY;
    const argTypes = node.args.map((arg) => this.visit(arg, param) || ANY);

    // Re-analyze class constructor with concrete argument types
    if (calleeType.kind === "class" && calleeType.astNode && !this._reanalysisGuard.has(calleeType.astNode)) {
      this._reanalysisGuard.add(calleeType.astNode);
      const saved = this._beginReanalysis();
      try {
        const classNode = calleeType.astNode;
        const classEnv = param.childScope();
        const thisType = new TypeInfo({ kind: "object", name: classNode.name, properties: {} });
        classEnv.define("this", thisType);

        for (let i = 0; i < classNode.constructorParams.length; i++) {
          classEnv.define(classNode.constructorParams[i], argTypes[i] || ANY);
        }

        for (const stmt of classNode.constructorBody) {
          this.visit(stmt, classEnv);
        }

        // Process methods
        for (const method of classNode.methods) {
          const methodEnv = classEnv.childScope();
          const methodParamTypes = method.params.map(() => ANY);
          for (const p of method.params) {
            methodEnv.define(p, ANY);
          }

          const prevReturn = this.currentReturnType;
          const prevInFunc = this.inFunctionScope;
          this.currentReturnType = VOID;
          this.inFunctionScope = true;

          for (const stmt of method.body) {
            this.visit(stmt, methodEnv);
          }

          const returnType = this.currentReturnType;
          this.currentReturnType = prevReturn;
          this.inFunctionScope = prevInFunc;

          thisType.properties[method.name] = new TypeInfo({
            kind: "function",
            paramTypes: methodParamTypes,
            returnType,
          });
        }

        return thisType;
      } finally {
        this._reanalysisGuard.delete(calleeType.astNode);
        this._endReanalysis(saved);
      }
    }

    // If callee is a class, return its instance type (with properties)
    if (calleeType.kind === "class" && calleeType.instanceType) {
      return calleeType.instanceType;
    }

    // Fallback: named object without properties (for constructor functions)
    const name = node.callee.name || null;
    return new TypeInfo({ kind: "object", name });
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
        new TypeCheckError(`Undefined variable ${node.name}`, node.line),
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
    const elementTypes = node.elements.map(
      (el) => this.visit(el, param) || ANY,
    );
    const firstKind = elementTypes[0].kind;
    const allSame = elementTypes.every((t) => t.kind === firstKind);
    if (!allSame) {
      this.result.warnings.push(
        `Mixed element types in array at line ${node.line}`,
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

    const arrowType = new TypeInfo({
      kind: "function",
      paramTypes,
      returnType,
    });
    arrowType.astNode = node;
    return arrowType;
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
