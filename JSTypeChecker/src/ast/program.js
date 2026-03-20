/**
 * Core type system and analysis infrastructure.
 */

export class TypeInfo {
  constructor({ kind, elementType = null, properties = null, paramTypes = null, returnType = null, unionTypes = null }) {
    this.kind = kind;
    this.elementType = elementType;
    this.properties = properties;
    this.paramTypes = paramTypes;
    this.returnType = returnType;
    this.unionTypes = unionTypes;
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

  childScope() {
    return new TypeEnvironment(this);
  }
}

export class TypeCheckError {
  constructor(message, line = null, column = null) {
    this.message = message;
    this.line = line;
    this.column = column;
  }

  toString() {
    const loc = this.line ? ` at line ${this.line}` : "";
    return `TypeCheckError${loc}: ${this.message}`;
  }
}

export class AnalysisResult {
  constructor() {
    this.errors = [];
    this.warnings = [];
    this.typeMap = {};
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
