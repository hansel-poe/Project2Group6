import { Visitor } from "../libs/visitor.js";
import { AnalysisResult, TypeEnvironment } from "./program.js";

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
  visitProgram(node, param) {}
  visitVarDeclaration(node, param) {}
  visitAssignment(node, param) {}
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
  visitIdentifier(node, param) {}
  visitNumberLiteral(node, param) {}
  visitStringLiteral(node, param) {}
  visitBooleanLiteral(node, param) {}
  visitNullLiteral(node, param) {}
  visitUndefinedLiteral(node, param) {}
  visitArrayLiteral(node, param) {}
  visitObjectLiteral(node, param) {}
  visitArrowFunction(node, param) {}
  visitTernaryExpr(node, param) {}
  visitTypeofExpr(node, param) {}
}
