import { Node } from "../libs/node.js";

export class VarDeclaration extends Node {
  constructor(kind, name, init, line) {
    super();
    this.kind = kind; // "let" or "const"
    this.name = name;
    this.init = init; // Node | null
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitVarDeclaration(this, param);
  }
}

export class Assignment extends Node {
  constructor(target, value, line) {
    super();
    this.target = target;
    this.value = value;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitAssignment(this, param);
  }
}

export class FunctionDeclaration extends Node {
  constructor(name, params, body, line) {
    super();
    this.name = name;
    this.params = params; // string[]
    this.body = body; // Node[]
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitFunctionDeclaration(this, param);
  }
}

export class ReturnStatement extends Node {
  constructor(value, line) {
    super();
    this.value = value; // Node | null
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitReturnStatement(this, param);
  }
}

export class IfStatement extends Node {
  constructor(condition, thenBlock, elseBlock, line) {
    super();
    this.condition = condition;
    this.thenBlock = thenBlock; // Node[]
    this.elseBlock = elseBlock; // Node[] | null
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitIfStatement(this, param);
  }
}

export class WhileStatement extends Node {
  constructor(condition, body, line) {
    super();
    this.condition = condition;
    this.body = body; // Node[]
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitWhileStatement(this, param);
  }
}

export class ForStatement extends Node {
  constructor(init, condition, update, body, line) {
    super();
    this.init = init; // Node | null
    this.condition = condition; // Node | null
    this.update = update; // Node | null
    this.body = body; // Node[]
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitForStatement(this, param);
  }
}

export class TryStatement extends Node {
  constructor(block, handler, finalizer, line) {
    super();
    this.block = block; // Node[]
    this.handler = handler; // { param: string|null, body: Node[] } | null
    this.finalizer = finalizer; // Node[] | null
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitTryStatement(this, param);
  }
}

export class ClassDeclaration extends Node {
  constructor(name, constructorParams, constructorBody, methods, line) {
    super();
    this.name = name;
    this.constructorParams = constructorParams; // string[]
    this.constructorBody = constructorBody; // Node[]
    this.methods = methods; // [{ name, params, body }]
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitClassDeclaration(this, param);
  }
}

export class ExpressionStatement extends Node {
  constructor(expression, line) {
    super();
    this.expression = expression;
    this.line = line;
  }
  accept(visitor, param) {
    return visitor.visitExpressionStatement(this, param);
  }
}
