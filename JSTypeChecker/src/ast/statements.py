from __future__ import annotations
from dataclasses import dataclass
from ..libs.node import Node


@dataclass
class VarDeclaration(Node):
    kind: str           # "let" or "const"
    name: str
    init: Node | None
    line: int

    def accept(self, visitor, param):
        return visitor.visit_VarDeclaration(self, param)


@dataclass
class Assignment(Node):
    target: Node
    value: Node
    line: int

    def accept(self, visitor, param):
        return visitor.visit_Assignment(self, param)


@dataclass
class FunctionDeclaration(Node):
    name: str
    params: list[str]
    body: list[Node]
    line: int

    def accept(self, visitor, param):
        return visitor.visit_FunctionDeclaration(self, param)


@dataclass
class ReturnStatement(Node):
    value: Node | None
    line: int

    def accept(self, visitor, param):
        return visitor.visit_ReturnStatement(self, param)


@dataclass
class IfStatement(Node):
    condition: Node
    then_block: list[Node]
    else_block: list[Node] | None
    line: int

    def accept(self, visitor, param):
        return visitor.visit_IfStatement(self, param)


@dataclass
class WhileStatement(Node):
    condition: Node
    body: list[Node]
    line: int

    def accept(self, visitor, param):
        return visitor.visit_WhileStatement(self, param)


@dataclass
class ForStatement(Node):
    init: Node | None
    condition: Node | None
    update: Node | None
    body: list[Node]
    line: int

    def accept(self, visitor, param):
        return visitor.visit_ForStatement(self, param)


@dataclass
class ExpressionStatement(Node):
    expression: Node
    line: int

    def accept(self, visitor, param):
        return visitor.visit_ExpressionStatement(self, param)
