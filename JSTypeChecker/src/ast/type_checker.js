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
import { BinaryExpr, Identifier } from "./expressions.js";

/**
 * Visitor that walks the AST and performs type inference/checking.
 */
export class TypeChecker extends Visitor {
  constructor() {
    super();
    this.result = new AnalysisResult();
    this.currentReturnType = null;
    this.inFunctionScope = false;
    this.loopStack = [];
    this.branchStack = [];
    this.loopDepth = 0;
    this.currentLoopLine = null;
    this.currentBranchContext = null;
    this.currentFunctionType = null;
    this._reanalysisGuard = new Set();
    this._currentReturnPaths = [];
    this._pendingCallInfo = null;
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

  _syncFlowContexts() {
    this.loopDepth = this.loopStack.length;
    this.currentLoopLine = this.loopStack[this.loopStack.length - 1] ?? null;
    this.currentBranchContext =
      this.branchStack[this.branchStack.length - 1] ?? null;
  }

  _pushLoopContext(line) {
    this.loopStack.push(line);
    this._syncFlowContexts();
  }

  _popLoopContext() {
    const popped = this.loopStack.pop();
    this._syncFlowContexts();
    return popped;
  }

  _pushBranchContext(type, line) {
    this.branchStack.push({ type, line });
    this._syncFlowContexts();
  }

  _popBranchContext() {
    const popped = this.branchStack.pop();
    this._syncFlowContexts();
    return popped;
  }

  _recordEnclosingPaths(entry) {
    if (this.loopStack.length > 0) {
      entry.loopLine = this.currentLoopLine;
      entry.loopPath = [...this.loopStack];
    }
    if (this.branchStack.length > 0) {
      entry.branchPath = this.branchStack.map(({ type, line }) => ({
        type,
        line,
      }));
    }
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
      if (this._pendingCallInfo) {
        entry.functionCall = this._pendingCallInfo;
        this._pendingCallInfo = null;
      }
      if (this.loopDepth > 0) {
        entry.context = "loop";
      }
      if (this.currentBranchContext) {
        entry.branch = this.currentBranchContext.type;
        entry.branchLine = this.currentBranchContext.line;
      }
      this._recordEnclosingPaths(entry);
      this.result.typeFlows[name].push(entry);
    }
  }

  /**
   * Record a property-mutation flow entry for a global variable.
   */
  _recordPropertyFlow(objName, line, propName, newType, prevType, objType, env) {
    if (env.isDefinedInRoot(objName)) {
      if (!this.result.typeFlows[objName]) {
        this.result.typeFlows[objName] = [];
      }
      const entry = {
        line,
        type: String(objType),
        context: "property",
        property: propName,
        propertyType: String(newType),
      };
      if (prevType) entry.prevPropertyType = String(prevType);
      if (this.currentBranchContext) {
        entry.branch = this.currentBranchContext.type;
        entry.branchLine = this.currentBranchContext.line;
      }
      this._recordEnclosingPaths(entry);
      this.result.typeFlows[objName].push(entry);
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
        branchLine: line,
      };
      this._recordEnclosingPaths(entry);
      this.result.typeFlows[name].push(entry);
    }
  }

  /**
   * Return the variable name if node is an Identifier, else null.
   */
  _extractVarName(node) {
    return node instanceof Identifier ? node.name : null;
  }

  _normalizeLoopPath(entry) {
    if (!entry) return [];
    if (Array.isArray(entry.loopPath)) return [...entry.loopPath];
    if (entry.loopLine != null) return [entry.loopLine];
    return [];
  }

  _normalizeBranchPath(entry) {
    if (!entry) return [];
    if (Array.isArray(entry.branchPath)) {
      return entry.branchPath.map(({ line, type }) => ({ line, type }));
    }
    if (entry.branch != null && entry.branchLine != null) {
      return [{ line: entry.branchLine, type: entry.branch }];
    }
    return [];
  }

  _branchContextEquals(a, b) {
    return a?.line === b?.line && a?.type === b?.type;
  }

  _loopPathsEqual(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  _loopPathStartsWith(path, prefix) {
    if (prefix.length > path.length) return false;
    for (let i = 0; i < prefix.length; i++) {
      if (path[i] !== prefix[i]) return false;
    }
    return true;
  }

  _branchPathEquals(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!this._branchContextEquals(a[i], b[i])) return false;
    }
    return true;
  }

  _branchPathStartsWith(path, prefix) {
    if (prefix.length > path.length) return false;
    for (let i = 0; i < prefix.length; i++) {
      if (!this._branchContextEquals(path[i], prefix[i])) return false;
    }
    return true;
  }

  /**
   * Find the most recent typeFlow entry for varName at or before beforeLine.
   */
  _findCause(varName, beforeLine) {
    const flows = this.result.typeFlows[varName];
    if (!flows) return null;
    let best = null;
    for (const entry of flows) {
      if (entry.line <= beforeLine) best = entry;
    }
    return best;
  }

  _findLatestFlowBeforeIndex(flows, beforeIndex, predicate) {
    for (let i = beforeIndex - 1; i >= 0; i--) {
      if (predicate(flows[i])) return flows[i];
    }
    return null;
  }

  _findMergeContributorEntries(varName, mergeEntry) {
    const flows = this.result.typeFlows[varName];
    if (!flows) return [];

    const mergeIndex = flows.indexOf(mergeEntry);
    if (mergeIndex <= 0) return [];

    const mergeLoopPath = this._normalizeLoopPath(mergeEntry);
    const mergeBranchPath = this._normalizeBranchPath(mergeEntry);
    const branchLine = mergeEntry.branchLine ?? mergeEntry.line;
    const branchLabels = (mergeEntry.branches || []).map((b) => b.label);

    if (branchLabels.includes("before loop") && branchLine != null) {
      const parentLoopPath =
        mergeLoopPath.length > 0 ? mergeLoopPath.slice(0, -1) : [];
      const bodyLoopPath = [...mergeLoopPath, branchLine];

      const beforeLoopEntry = this._findLatestFlowBeforeIndex(
        flows,
        mergeIndex,
        (entry) =>
          this._loopPathsEqual(this._normalizeLoopPath(entry), parentLoopPath) &&
          this._branchPathEquals(
            this._normalizeBranchPath(entry),
            mergeBranchPath,
          ),
      );

      const loopBodyEntry = this._findLatestFlowBeforeIndex(flows, mergeIndex, (entry) => {
        const entryLoopPath = this._normalizeLoopPath(entry);
        return (
          this._branchPathEquals(this._normalizeBranchPath(entry), mergeBranchPath) &&
          this._loopPathStartsWith(entryLoopPath, bodyLoopPath)
        );
      });

      return [beforeLoopEntry, loopBodyEntry].filter(Boolean);
    }

    if (branchLine != null && branchLabels.includes("if-branch")) {
      const thenPath = [...mergeBranchPath, { line: branchLine, type: "if-then" }];
      const elseLabel =
        mergeEntry.branches && mergeEntry.branches.length > 1
          ? mergeEntry.branches[1].label
          : null;

      const thenEntry = this._findLatestFlowBeforeIndex(flows, mergeIndex, (entry) => {
        const entryLoopPath = this._normalizeLoopPath(entry);
        const entryBranchPath = this._normalizeBranchPath(entry);
        return (
          this._loopPathsEqual(entryLoopPath, mergeLoopPath) &&
          this._branchPathStartsWith(entryBranchPath, thenPath)
        );
      });

      let elseEntry = null;
      if (elseLabel === "else-branch") {
        const elsePath = [...mergeBranchPath, { line: branchLine, type: "if-else" }];
        elseEntry = this._findLatestFlowBeforeIndex(flows, mergeIndex, (entry) => {
          const entryLoopPath = this._normalizeLoopPath(entry);
          const entryBranchPath = this._normalizeBranchPath(entry);
          return (
            this._loopPathsEqual(entryLoopPath, mergeLoopPath) &&
            this._branchPathStartsWith(entryBranchPath, elsePath)
          );
        });
      } else {
        elseEntry = this._findLatestFlowBeforeIndex(
          flows,
          mergeIndex,
          (entry) =>
            this._loopPathsEqual(this._normalizeLoopPath(entry), mergeLoopPath) &&
            this._branchPathEquals(
              this._normalizeBranchPath(entry),
              mergeBranchPath,
            ),
        );
      }

      return [thenEntry, elseEntry].filter(Boolean);
    }

    return [];
  }

  _expandCauseEntries(varName, entry, visited = new Set()) {
    if (!entry) return [];

    const flows = this.result.typeFlows[varName] || [];
    const entryIndex = flows.indexOf(entry);
    const visitKey = `${varName}:${entryIndex}`;
    if (visited.has(visitKey)) return [];
    visited.add(visitKey);

    if (entry.context !== "merge") return [entry];

    const contributors = this._findMergeContributorEntries(varName, entry);
    if (contributors.length === 0) return [entry];

    const expanded = contributors.flatMap((contributor) =>
      this._expandCauseEntries(varName, contributor, visited),
    );
    return expanded.length > 0 ? expanded : [entry];
  }

  _makeCauses(varName, beforeLine, role) {
    const entry = this._findCause(varName, beforeLine);
    if (!entry) return [];

    const expandedEntries = this._expandCauseEntries(varName, entry);
    const seen = new Set();
    const causes = [];

    for (const causeEntry of expandedEntries) {
      const key = `${varName}:${causeEntry.line}:${causeEntry.type}:${role}`;
      if (seen.has(key)) continue;
      seen.add(key);
      causes.push({
        varName,
        type: causeEntry.type,
        line: causeEntry.line,
        role,
      });
    }

    return causes;
  }

  _getRecursiveFallbackReturnType(calleeType) {
    if (
      calleeType.returnType &&
      calleeType.returnType.kind !== "any" &&
      calleeType.returnType.kind !== "void"
    ) {
      return calleeType.returnType;
    }

    if (
      this.currentReturnType &&
      this.currentReturnType.kind !== "any" &&
      this.currentReturnType.kind !== "void"
    ) {
      return this.currentReturnType;
    }

    return calleeType.returnType || ANY;
  }

  /**
   * Walk a binary expression tree, extract all Identifier leaves,
   * and look up their most recent flow entry as causes.
   */
  _collectBinaryCauses(node, errorLine) {
    const causes = [];
    const seen = new Set();
    const walk = (n) => {
      if (n instanceof BinaryExpr) {
        walk(n.left);
        walk(n.right);
        return;
      }
      const varName = this._extractVarName(n);
      if (varName && !seen.has(varName)) {
        seen.add(varName);
        causes.push(...this._makeCauses(varName, errorLine, "operand"));
      }
    };
    walk(node);
    return causes;
  }

  /**
   * Report a type mismatch as an error regardless of scope.
   */
  _reportMismatch(message, line, causes = []) {
    this.result.errors.push(new TypeCheckError(message, line, null, causes));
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
    this._pendingCallInfo = null;
    let type = UNDEFINED;
    if (node.init) {
      type = this.visit(node.init, param) || UNDEFINED;
    }
    param.define(node.name, type, node.kind === "const");
    this._recordTypeFlow(node.name, node.line, type, param);

    // Attach field types for objects with properties (skip methods)
    if (type.kind === "object" && type.properties && Object.keys(type.properties).length > 0) {
      const flows = this.result.typeFlows[node.name];
      if (flows && flows.length > 0) {
        const lastEntry = flows[flows.length - 1];
        lastEntry.properties = {};
        for (const [k, v] of Object.entries(type.properties)) {
          if (v.kind !== "function") lastEntry.properties[k] = String(v);
        }
      }
    }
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
    this._pendingCallInfo = null;
    const valueType = this.visit(node.value, param) || ANY;

    // Handle this.prop = value (class constructor property tracking)
    if (node.target.object && node.target.object.name === "this" && node.target.property) {
      const thisType = param.lookup("this");
      if (thisType && thisType.kind === "object") {
        if (!thisType.properties) thisType.properties = {};
        thisType.properties[node.target.property] = valueType;
      }
    }

    // Handle obj.prop = value (property mutation on a known object)
    if (node.target.object && node.target.object.name !== "this" && node.target.property) {
      const objName = node.target.object.name;
      const propName = node.target.property;
      const objType = param.lookup(objName);

      if (objType && objType.kind === "object" && objType.properties) {
        if (!(propName in objType.properties)) {
          // Property does not exist on this object type
          const typeName = objType.name || "object";
          const causes = this._makeCauses(objName, node.line, "object");
          this.result.errors.push(
            new TypeCheckError(
              `Property '${propName}' does not exist on type '${typeName}'`,
              node.line,
              null,
              causes,
            ),
          );
        } else {
          const prevType = objType.properties[propName];

          // Warn if property type changes
          if (prevType && prevType.kind !== "any" && valueType.kind !== "any" && !typesMatch(prevType, valueType)) {
            this.result.warnings.push(
              `Property '${propName}' type changed from ${prevType} to ${valueType} at line ${node.line}`
            );
          }

          objType.properties[propName] = valueType;
          this._recordPropertyFlow(objName, node.line, propName, valueType, prevType, objType, param);
        }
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
          const declFlow = this.result.typeFlows[node.target.name];
          const declLine = declFlow && declFlow.length > 0 ? declFlow[0].line : null;
          this.result.errors.push(
            new TypeCheckError(
              `Cannot assign to const ${node.target.name}`,
              node.line,
              null,
              declLine
                ? [{ varName: node.target.name, type: String(existing), line: declLine, role: "const declaration" }]
                : [],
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
    const prevFuncType = this.currentFunctionType;
    const prevPaths = this._currentReturnPaths;
    this.currentReturnType = VOID;
    this.inFunctionScope = true;
    this.currentFunctionType = funcType;
    this._currentReturnPaths = [];

    for (const stmt of node.body) {
      this.visit(stmt, funcEnv);
    }

    const returnType = this.currentReturnType;
    this.currentReturnType = prevReturn;
    this.inFunctionScope = prevInFunc;
    this.currentFunctionType = prevFuncType;
    this._currentReturnPaths = prevPaths;

    // Update provisional type with actual return type
    funcType.returnType = returnType;
  }

  visitReturnStatement(node, param) {
    if (node.value) {
      const type = this.visit(node.value, param) || UNDEFINED;
      if (this.currentReturnType === VOID) {
        this.currentReturnType = type;
      } else {
        this.currentReturnType = mergeTypes(this.currentReturnType, type);
      }
      if (this.currentFunctionType) {
        this.currentFunctionType.returnType = this.currentReturnType;
      }
      this._currentReturnPaths.push({ type: String(type), line: node.line });
      return type;
    }
    if (this.currentReturnType === VOID) {
      this.currentReturnType = UNDEFINED;
    } else {
      this.currentReturnType = mergeTypes(this.currentReturnType, UNDEFINED);
    }
    if (this.currentFunctionType) {
      this.currentFunctionType.returnType = this.currentReturnType;
    }
    this._currentReturnPaths.push({ type: "undefined", line: node.line });
    return UNDEFINED;
  }

  visitIfStatement(node, param) {
    this.visit(node.condition, param);

    // Snapshot bindings before branches
    const before = param.snapshotChain();

    // Visit then-branch with branch context
    this._pushBranchContext("if-then", node.line);

    const thenEnv = param.childScope();
    for (const stmt of node.thenBlock) {
      this.visit(stmt, thenEnv);
    }
    const afterThen = param.allBindings();
    this._popBranchContext();

    // Restore to pre-branch state
    param.restoreChain(before);

    // Visit else-branch with branch context
    this._pushBranchContext("if-else", node.line);

    if (node.elseBlock) {
      const elseEnv = param.childScope();
      for (const stmt of node.elseBlock) {
        this.visit(stmt, elseEnv);
      }
    }
    const afterElse = param.allBindings();
    this._popBranchContext();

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
    this._pushLoopContext(node.line);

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
    this._popLoopContext();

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
    this._pushLoopContext(node.line);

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
    this._popLoopContext();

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
    const result = this.visit(node.expression, param);
    this._pendingCallInfo = null;
    return result;
  }

  // --- Expression visitors ---

  /**
   * Flatten a + chain into its leaf operand types.
   * Recurses directly on + nodes (bypassing visitor dispatch) so that
   * only the outermost + in a chain calls visitBinaryExpr.
   */
  _flattenPlusTypes(node, param) {
    if (node instanceof BinaryExpr && node.op === "+") {
      const leftTypes = this._flattenPlusTypes(node.left, param);
      const rightTypes = this._flattenPlusTypes(node.right, param);
      return [...leftTypes, ...rightTypes];
    }
    const type = this.visit(node, param) || ANY;
    return [type];
  }

  /**
   * Compute the result type of a single a + b operation.
   */
  _plusResultType(leftType, rightType) {
    const leftKinds = getKinds(leftType);
    const rightKinds = getKinds(rightType);

    if (
      leftKinds.every((k) => k === "string") &&
      rightKinds.every((k) => k === "string")
    ) {
      return STRING;
    }
    if (
      leftKinds.every((k) => k === "number" || k === "any") &&
      rightKinds.every((k) => k === "number" || k === "any")
    ) {
      return NUMBER;
    }
    if (leftKinds.includes("string") || rightKinds.includes("string")) {
      if (leftKinds.includes("number") || rightKinds.includes("number")) {
        return mergeTypes(STRING, NUMBER);
      }
      return STRING;
    }
    return mergeTypes(leftType, rightType);
  }

  visitBinaryExpr(node, param) {
    // For + chains, flatten all operands and report a single combined error
    if (node.op === "+") {
      const operandTypes = this._flattenPlusTypes(node, param);

      // Check if any adjacent pair has mismatched types
      let hasMismatch = false;
      for (let i = 0; i < operandTypes.length - 1; i++) {
        if (!typesMatch(operandTypes[i], operandTypes[i + 1])) {
          hasMismatch = true;
          break;
        }
      }

      if (hasMismatch) {
        const typeStr = operandTypes.map((t) => String(t)).join(" + ");
        const causes = this._collectBinaryCauses(node, node.line);
        this._reportMismatch(
          `Type mismatch in '+': ${typeStr}`,
          node.line,
          causes,
        );
      }

      // Fold left-to-right to compute result type
      let result = operandTypes[0];
      for (let i = 1; i < operandTypes.length; i++) {
        result = this._plusResultType(result, operandTypes[i]);
      }
      return result;
    }

    const leftType = this.visit(node.left, param) || ANY;
    const rightType = this.visit(node.right, param) || ANY;

    // Check for type mismatch on any binary op (skip operators that
    // intentionally take different types on each side)
    if (
      node.op !== "instanceof" &&
      node.op !== "in" &&
      !typesMatch(leftType, rightType)
    ) {
      const causes = this._collectBinaryCauses(node, node.line);
      this._reportMismatch(
        `Type mismatch in '${node.op}': ${leftType} ${node.op} ${rightType}`,
        node.line,
        causes,
      );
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
        const varName = this._extractVarName(node.operand);
        const causes = varName ? this._makeCauses(varName, node.line, "operand") : [];
        this._reportMismatch(
          `Operand of unary '-' must be number, got ${operandType}`,
          node.line,
          causes,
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
      if (calleeType.astNode && this._reanalysisGuard.has(calleeType.astNode)) {
        return this._getRecursiveFallbackReturnType(calleeType);
      }

      // Re-analyze function body with concrete argument types for better inference
      if (calleeType.astNode && !this._reanalysisGuard.has(calleeType.astNode)) {
        this._reanalysisGuard.add(calleeType.astNode);
        const saved = this._beginReanalysis();
        let returnType;
        let returnPaths;
        try {
          const funcNode = calleeType.astNode;
          const funcEnv = param.childScope();
          const params = funcNode.params || [];
          for (let i = 0; i < params.length; i++) {
            funcEnv.define(params[i], argTypes[i] || ANY);
          }

          const prevReturn = this.currentReturnType;
          const prevInFunc = this.inFunctionScope;
          const prevFuncType = this.currentFunctionType;
          const prevPaths = this._currentReturnPaths;
          this.currentReturnType = VOID;
          this.inFunctionScope = true;
          this.currentFunctionType = calleeType;
          this._currentReturnPaths = [];

          if (Array.isArray(funcNode.body)) {
            for (const stmt of funcNode.body) {
              this.visit(stmt, funcEnv);
            }
          } else {
            // Arrow function expression body
            this.currentReturnType = this.visit(funcNode.body, funcEnv) || UNDEFINED;
            this._currentReturnPaths.push({ type: String(this.currentReturnType), line: funcNode.line });
          }

          returnType = this.currentReturnType;
          returnPaths = this._currentReturnPaths;
          this.currentReturnType = prevReturn;
          this.inFunctionScope = prevInFunc;
          this.currentFunctionType = prevFuncType;
          this._currentReturnPaths = prevPaths;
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
        // Expose return paths for flow recording
        const calleeName = node.callee.name || node.callee.property || "function";
        if (returnPaths && returnPaths.length > 0) {
          this._pendingCallInfo = { functionName: calleeName, returnPaths };
        }
        return returnType;
      }
      return calleeType.returnType || ANY;
    }
    if (calleeType.kind !== "any") {
      const calleeName = this._extractVarName(node.callee);
      const causes = calleeName
        ? this._makeCauses(calleeName, node.line, "callee")
        : [];
      this.result.errors.push(
        new TypeCheckError(`${calleeType} is not callable`, node.line, null, causes),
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

    // Re-analyze constructor function with concrete argument types
    if (calleeType.kind === "function" && calleeType.astNode && !this._reanalysisGuard.has(calleeType.astNode)) {
      this._reanalysisGuard.add(calleeType.astNode);
      const saved = this._beginReanalysis();
      try {
        const funcNode = calleeType.astNode;
        const funcEnv = param.childScope();
        const name = node.callee.name || null;
        const thisType = new TypeInfo({ kind: "object", name, properties: {} });
        funcEnv.define("this", thisType);

        const params = funcNode.params || [];
        for (let i = 0; i < params.length; i++) {
          funcEnv.define(params[i], argTypes[i] || ANY);
        }

        if (Array.isArray(funcNode.body)) {
          for (const stmt of funcNode.body) {
            this.visit(stmt, funcEnv);
          }
        }

        return thisType;
      } finally {
        this._reanalysisGuard.delete(calleeType.astNode);
        this._endReanalysis(saved);
      }
    }

    // Fallback: named object without properties
    const name = node.callee.name || null;
    return new TypeInfo({ kind: "object", name });
  }

  visitMemberExpr(node, param) {
    const objType = this.visit(node.object, param) || ANY;
    if (objType.kind === "object" && objType.properties) {
      if (node.property in objType.properties) {
        return objType.properties[node.property];
      }
      // Property does not exist on this object type
      const objName = this._extractVarName(node.object);
      const typeName = objType.name || "object";
      const causes = objName ? this._makeCauses(objName, node.line, "object") : [];
      this.result.errors.push(
        new TypeCheckError(
          `Property '${node.property}' does not exist on type '${typeName}'`,
          node.line,
          null,
          causes,
        ),
      );
      return ANY;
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
    const prevPaths = this._currentReturnPaths;
    this.currentReturnType = VOID;
    this.inFunctionScope = true;
    this._currentReturnPaths = [];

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
    this._currentReturnPaths = prevPaths;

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
