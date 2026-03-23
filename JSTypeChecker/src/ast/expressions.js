import { Node } from "../libs/node.js";

export class BinaryExpr extends Node {
  constructor(op, left, right, line) {
    super();
    this.op = op;
    this.left = left;
    this.right = right;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitBinaryExpr(this, param);
  }
}

export class UnaryExpr extends Node {
  constructor(op, operand, line) {
    super();
    this.op = op;
    this.operand = operand;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitUnaryExpr(this, param);
  }
}

export class TypeofExpr extends Node {
  constructor(operand, line) {
    super();
    this.operand = operand;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitTypeofExpr(this, param);
  }
}

export class CallExpr extends Node {
  constructor(callee, args, line) {
    super();
    this.callee = callee;
    this.args = args;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitCallExpr(this, param);
  }
}

export class MemberExpr extends Node {
  constructor(object, property, line) {
    super();
    this.object = object;
    this.property = property;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitMemberExpr(this, param);
  }
}

export class Identifier extends Node {
  constructor(name, line) {
    super();
    this.name = name;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitIdentifier(this, param);
  }
}

export class NumberLiteral extends Node {
  constructor(value, line) {
    super();
    this.value = value;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitNumberLiteral(this, param);
  }
}

export class StringLiteral extends Node {
  constructor(value, line) {
    super();
    this.value = value;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitStringLiteral(this, param);
  }
}

export class BooleanLiteral extends Node {
  constructor(value, line) {
    super();
    this.value = value;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitBooleanLiteral(this, param);
  }
}

export class NullLiteral extends Node {
  constructor(line) {
    super();
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitNullLiteral(this, param);
  }
}

export class UndefinedLiteral extends Node {
  constructor(line) {
    super();
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitUndefinedLiteral(this, param);
  }
}

export class ArrayLiteral extends Node {
  constructor(elements, line) {
    super();
    this.elements = elements;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitArrayLiteral(this, param);
  }
}

export class ObjectLiteral extends Node {
  constructor(properties, line) {
    super();
    this.properties = properties;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitObjectLiteral(this, param);
  }
}

export class ArrowFunction extends Node {
  constructor(params, body, line) {
    super();
    this.params = params;
    this.body = body;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitArrowFunction(this, param);
  }
}

export class NewExpr extends Node {
  constructor(callee, args, line) {
    super();
    this.callee = callee;
    this.args = args;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitNewExpr(this, param);
  }
}

export class TernaryExpr extends Node {
  constructor(condition, consequent, alternate, line) {
    super();
    this.condition = condition;
    this.consequent = consequent;
    this.alternate = alternate;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitTernaryExpr(this, param);
  }
}
