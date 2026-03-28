/**
 * Core type system and analysis infrastructure.
 */

export class TypeInfo {
  constructor({
    kind,
    name = null,
    elementType = null,
    properties = null,
    paramTypes = null,
    returnType = null,
    unionTypes = null,
    instanceType = null,
  }) {
    this.kind = kind;
    this.name = name;
    this.elementType = elementType;
    this.properties = properties;
    this.paramTypes = paramTypes;
    this.returnType = returnType;
    this.unionTypes = unionTypes;
    this.instanceType = instanceType;
  }

  toString() {
    if (this.kind === "array") {
      return `${this.elementType}[]`;
    }
    if (this.kind === "function") {
      const params = (this.paramTypes || []).map(String).join(", ");
      return `(${params}) => ${this.returnType}`;
    }
    if (this.kind === "union") {
      return (this.unionTypes || []).map(String).join(" | ");
    }
    if (this.kind === "class") {
      return "class " + this.name;
    }
    if (this.kind === "object" && this.name) {
      return this.name;
    }
    return this.kind;
  }
}

// Singleton type constants
export const NUMBER = new TypeInfo({ kind: "number" });
export const STRING = new TypeInfo({ kind: "string" });
export const BOOLEAN = new TypeInfo({ kind: "boolean" });
export const NULL = new TypeInfo({ kind: "null" });
export const UNDEFINED = new TypeInfo({ kind: "undefined" });
export const ANY = new TypeInfo({ kind: "any" });
export const VOID = new TypeInfo({ kind: "void" });

/**
 * Merge two types. Returns the same type if they match,
 * or a union type if they differ.
 */
export function mergeTypes(a, b) {
  if (!a) return b || ANY;
  if (!b) return a;
  if (a === b) return a;
  if (a.kind === b.kind && a.kind !== "union") {
    // For named objects, only collapse if names match
    if (a.kind === "object" && a.name !== b.name) {
      // fall through to union logic
    } else {
      return a;
    }
  }
  if (a.kind === "any" || b.kind === "any") return ANY;

  // Collect all unique types into a union
  const types = [];
  const seen = new Set();

  const typeKey = (t) =>
    t.kind === "object" && t.name ? `object:${t.name}` : t.kind;

  for (const t of a.kind === "union" ? a.unionTypes : [a]) {
    const key = typeKey(t);
    if (!seen.has(key)) {
      seen.add(key);
      types.push(t);
    }
  }
  for (const t of b.kind === "union" ? b.unionTypes : [b]) {
    const key = typeKey(t);
    if (!seen.has(key)) {
      seen.add(key);
      types.push(t);
    }
  }

  if (types.length === 1) return types[0];
  return new TypeInfo({ kind: "union", unionTypes: types });
}

/**
 * Get the set of primitive kinds from a type (expanding unions).
 */
export function getKinds(type) {
  if (type.kind === "union") {
    return type.unionTypes.map((t) => t.kind);
  }
  return [type.kind];
}

export class TypeEnvironment {
  constructor(parent = null) {
    this.parent = parent;
    this.bindings = {};
    this.isConst = {};
  }

  lookup(name) {
    if (name in this.bindings) {
      return this.bindings[name];
    }
    if (this.parent) {
      return this.parent.lookup(name);
    }
    return null;
  }

  define(name, typeInfo, isConst = false) {
    this.bindings[name] = typeInfo;
    this.isConst[name] = isConst;
  }

  assign(name, typeInfo) {
    if (name in this.bindings) {
      if (this.isConst[name]) {
        return false;
      }
      this.bindings[name] = typeInfo;
      return true;
    }
    if (this.parent) {
      return this.parent.assign(name, typeInfo);
    }
    return false;
  }

  /**
   * Force-set a binding's type (for branch merging), bypassing const check.
   * Walks the parent chain to find where the name is defined.
   */
  setType(name, typeInfo) {
    if (name in this.bindings) {
      this.bindings[name] = typeInfo;
      return;
    }
    if (this.parent) {
      this.parent.setType(name, typeInfo);
    }
  }

  /**
   * Check if a variable is defined in the root (global) scope.
   */
  isDefinedInRoot(name) {
    let root = this;
    while (root.parent) root = root.parent;
    return name in root.bindings;
  }

  childScope() {
    return new TypeEnvironment(this);
  }

  /**
   * Snapshot bindings for this scope and all parent scopes.
   * Returns an array of { env, bindings } objects.
   */
  snapshotChain() {
    const chain = [];
    let env = this;
    while (env) {
      chain.push({ env, bindings: { ...env.bindings } });
      env = env.parent;
    }
    return chain;
  }

  /**
   * Restore bindings from a previous snapshot.
   */
  restoreChain(chain) {
    for (const { env, bindings } of chain) {
      env.bindings = { ...bindings };
    }
  }

  /**
   * Get a flat map of all accessible bindings (this scope + parents).
   * Child bindings shadow parent bindings.
   */
  allBindings() {
    const result = {};
    let env = this;
    while (env) {
      for (const name of Object.keys(env.bindings)) {
        if (!(name in result)) {
          result[name] = env.bindings[name];
        }
      }
      env = env.parent;
    }
    return result;
  }
}

export class TypeCheckError {
  constructor(message, line = null, column = null, causes = []) {
    this.message = message;
    this.line = line;
    this.column = column;
    this.causes = causes; // [{ varName, type, line, role }]
  }

  toString() {
    const loc = this.line ? ` at line ${this.line}` : "";
    return `TypeCheckError${loc}: ${this.message}`;
  }
}

/**
 * Check if two types match (same kind, accounting for unions and any).
 */
export function typesMatch(a, b) {
  if (a.kind === "any" || b.kind === "any") return true;
  if (a === b) return true;
  // Named objects with different names don't match
  if (a.kind === "object" && b.kind === "object" && (a.name || b.name)) {
    return a.name === b.name;
  }
  const aKinds = getKinds(a);
  const bKinds = getKinds(b);
  if (aKinds.length !== bKinds.length) return false;
  const bSet = new Set(bKinds);
  return aKinds.every((k) => bSet.has(k));
}

export class AnalysisResult {
  constructor() {
    this.errors = [];
    this.warnings = [];
    this.typeMap = {};
    this.typeFlows = {}; // { variableName: [{ line, type }] }
  }

  get ok() {
    return this.errors.length === 0;
  }
}

export class Program {
  constructor(statements) {
    this.statements = statements;
  }

  accept(visitor, param) {
    return visitor.visitProgram(this, param);
  }
}
