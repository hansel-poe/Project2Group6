import { Visitor } from "../libs/visitor.js";
import { AnalysisResult, NUMBER, BOOLEAN, NULL, ANY, STRING, TypeCheckError, TypeEnvironment, UNDEFINED } from "./program.js";

/**
 * Visitor that walks the AST and performs type inference/checking.
 *
 * TODO: Implement all visit methods with type checking logic.
 */
export class TypeChecker extends Visitor {
  constructor() {
    super();
    this.result = new AnalysisResult();
  }

  check(program) {
    const globalEnv = new TypeEnvironment();
    this.visit(program, globalEnv);
    return this.result;
  }

  // --- Statement visitors (stubs) ---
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
      type = this.visit(node.init, param);
    }

    param.define(node.name, type, node.kind === "const");
  }

  visitAssignment(node, param) {
    const valueType = this.visit(node.value, param);

    if (node.target.name) {
      const success = param.assign(node.target.name, valueType);
      if (!success) {
        this.result.errors.push(
          new TypeCheckError(`Cannot assign to ${node.target.name}`, node.line)
        )
      }
    }

    return valueType;
  }

  visitFunctionDeclaration(node, param) {}
  visitReturnStatement(node, param) {}
  visitIfStatement(node, param) {}
  visitWhileStatement(node, param) {}
  visitForStatement(node, param) {}
  visitExpressionStatement(node, param) {}

  // --- Expression visitors (stubs) ---
  visitBinaryExpr(node, param) {}
  visitUnaryExpr(node, param) {}
  visitCallExpr(node, param) {}
  visitMemberExpr(node, param) {}

  visitIdentifier(node, param) {
    const type = param.lookup(node.name);
    if (!type) {
      this.result.errors.push(
        new TypeCheckError(`Undefined variable ${node.name}`, node.line)
      )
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

  visitArrayLiteral(node, param) {}
  visitObjectLiteral(node, param) {}
  visitArrowFunction(node, param) {}
  visitTernaryExpr(node, param) {}
  visitTypeofExpr(node, param) {}
}
