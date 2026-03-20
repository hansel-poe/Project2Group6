import { Visitor } from "../libs/visitor.js";
import {
  AnalysisResult, TypeCheckError, TypeEnvironment, TypeInfo,
  NUMBER, STRING, BOOLEAN, NULL, UNDEFINED, ANY, VOID,
} from "./program.js";

/**
 * Visitor that walks the AST and performs type inference/checking.
 */
export class TypeChecker extends Visitor {
  constructor() {
    super();
    this.result = new AnalysisResult();
    this.currentReturnType = null;
  }

  check(program) {
    const globalEnv = new TypeEnvironment();
    this.visit(program, globalEnv);
    return this.result;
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
  }

  visitAssignment(node, param) {
    const valueType = this.visit(node.value, param) || ANY;

    if (node.target.name) {
      const existing = param.lookup(node.target.name);
      if (!existing) {
        this.result.errors.push(
          new TypeCheckError(`Undefined variable ${node.target.name}`, node.line)
        );
      } else {
        const success = param.assign(node.target.name, valueType);
        if (!success) {
          this.result.errors.push(
            new TypeCheckError(`Cannot assign to const ${node.target.name}`, node.line)
          );
        }
      }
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
    this.currentReturnType = VOID;

    for (const stmt of node.body) {
      this.visit(stmt, funcEnv);
    }

    const returnType = this.currentReturnType;
    this.currentReturnType = prevReturn;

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
    const thenEnv = param.childScope();
    for (const stmt of node.thenBlock) {
      this.visit(stmt, thenEnv);
    }
    if (node.elseBlock) {
      const elseEnv = param.childScope();
      for (const stmt of node.elseBlock) {
        this.visit(stmt, elseEnv);
      }
    }
  }

  visitWhileStatement(node, param) {
    this.visit(node.condition, param);
    const bodyEnv = param.childScope();
    for (const stmt of node.body) {
      this.visit(stmt, bodyEnv);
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
    const bodyEnv = forEnv.childScope();
    for (const stmt of node.body) {
      this.visit(stmt, bodyEnv);
    }
  }

  visitExpressionStatement(node, param) {
    return this.visit(node.expression, param);
  }

  // --- Expression visitors ---

  visitBinaryExpr(node, param) {
    const leftType = this.visit(node.left, param) || ANY;
    const rightType = this.visit(node.right, param) || ANY;

    // Addition: number+number or string+string ok, mixed types warn
    if (node.op === "+") {
      if (leftType.kind !== rightType.kind &&
          leftType.kind !== "any" && rightType.kind !== "any") {
        this.result.warnings.push(
          `Mixed types in + operation: ${leftType} + ${rightType} at line ${node.line}`
        );
      }
      if (leftType.kind === "string" || rightType.kind === "string") {
        return STRING;
      }
      if (leftType.kind === "number" && rightType.kind === "number") {
        return NUMBER;
      }
      return leftType.kind !== "any" ? leftType : rightType;
    }

    // Arithmetic: both operands must be numbers
    if (["-", "*", "/", "%"].includes(node.op)) {
      if (leftType.kind !== "number" && leftType.kind !== "any") {
        this.result.errors.push(
          new TypeCheckError(`Left operand of ${node.op} must be number, got ${leftType}`, node.line)
        );
      }
      if (rightType.kind !== "number" && rightType.kind !== "any") {
        this.result.errors.push(
          new TypeCheckError(`Right operand of ${node.op} must be number, got ${rightType}`, node.line)
        );
      }
      return NUMBER;
    }

    // Comparison operators
    if (["===", "!==", "<", ">", "<=", ">=", "==", "!="].includes(node.op)) {
      return BOOLEAN;
    }

    // Logical operators
    if (node.op === "&&" || node.op === "||") {
      if (leftType.kind === rightType.kind) {
        return leftType;
      }
      return ANY;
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
        this.result.errors.push(
          new TypeCheckError(`Operand of unary - must be number, got ${operandType}`, node.line)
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
    this.currentReturnType = VOID;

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
    if (consequentType.kind === alternateType.kind) {
      return consequentType;
    }
    return ANY;
  }

  visitTypeofExpr(node, param) {
    this.visit(node.operand, param);
    return STRING;
  }
}
