/**
 * Abstract visitor with dispatch method and stub visit methods.
 */
export class Visitor {
  visit(node, param = null) {
    return node.accept(this, param);
  }

  // --- Statement visitors ---
  visitProgram(node, param) {
    throw new Error("visitProgram not implemented");
  }
  visitVarDeclaration(node, param) {
    throw new Error("visitVarDeclaration not implemented");
  }
  visitAssignment(node, param) {
    throw new Error("visitAssignment not implemented");
  }
  visitFunctionDeclaration(node, param) {
    throw new Error("visitFunctionDeclaration not implemented");
  }
  visitReturnStatement(node, param) {
    throw new Error("visitReturnStatement not implemented");
  }
  visitIfStatement(node, param) {
    throw new Error("visitIfStatement not implemented");
  }
  visitWhileStatement(node, param) {
    throw new Error("visitWhileStatement not implemented");
  }
  visitForStatement(node, param) {
    throw new Error("visitForStatement not implemented");
  }
  visitTryStatement(node, param) {
    throw new Error("visitTryStatement not implemented");
  }
  visitClassDeclaration(node, param) {
    throw new Error("visitClassDeclaration not implemented");
  }
  visitExpressionStatement(node, param) {
    throw new Error("visitExpressionStatement not implemented");
  }

  // --- Expression visitors ---
  visitBinaryExpr(node, param) {
    throw new Error("visitBinaryExpr not implemented");
  }
  visitUnaryExpr(node, param) {
    throw new Error("visitUnaryExpr not implemented");
  }
  visitCallExpr(node, param) {
    throw new Error("visitCallExpr not implemented");
  }
  visitMemberExpr(node, param) {
    throw new Error("visitMemberExpr not implemented");
  }
  visitIdentifier(node, param) {
    throw new Error("visitIdentifier not implemented");
  }
  visitNumberLiteral(node, param) {
    throw new Error("visitNumberLiteral not implemented");
  }
  visitStringLiteral(node, param) {
    throw new Error("visitStringLiteral not implemented");
  }
  visitBooleanLiteral(node, param) {
    throw new Error("visitBooleanLiteral not implemented");
  }
  visitNullLiteral(node, param) {
    throw new Error("visitNullLiteral not implemented");
  }
  visitUndefinedLiteral(node, param) {
    throw new Error("visitUndefinedLiteral not implemented");
  }
  visitArrayLiteral(node, param) {
    throw new Error("visitArrayLiteral not implemented");
  }
  visitObjectLiteral(node, param) {
    throw new Error("visitObjectLiteral not implemented");
  }
  visitArrowFunction(node, param) {
    throw new Error("visitArrowFunction not implemented");
  }
  visitNewExpr(node, param) {
    throw new Error("visitNewExpr not implemented");
  }
  visitTernaryExpr(node, param) {
    throw new Error("visitTernaryExpr not implemented");
  }
  visitTypeofExpr(node, param) {
    throw new Error("visitTypeofExpr not implemented");
  }
}
