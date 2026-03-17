from __future__ import annotations
from dataclasses import dataclass
from ..libs.node import Node


@dataclass
class BinaryExpr(Node):
    op: str
    left: Node
    right: Node
    line: int

    def accept(self, visitor, param):
        return visitor.visit_BinaryExpr(self, param)


@dataclass
class UnaryExpr(Node):
    op: str
    operand: Node
    line: int

    def accept(self, visitor, param):
        return visitor.visit_UnaryExpr(self, param)


@dataclass
class TypeofExpr(Node):
    operand: Node
    line: int

    def accept(self, visitor, param):
        return visitor.visit_TypeofExpr(self, param)


@dataclass
class CallExpr(Node):
    callee: Node
    args: list[Node]
    line: int

    def accept(self, visitor, param):
        return visitor.visit_CallExpr(self, param)


@dataclass
class MemberExpr(Node):
    object: Node
    property: str
    line: int

    def accept(self, visitor, param):
        return visitor.visit_MemberExpr(self, param)


@dataclass
class Identifier(Node):
    name: str
    line: int

    def accept(self, visitor, param):
        return visitor.visit_Identifier(self, param)


@dataclass
class NumberLiteral(Node):
    value: float
    line: int

    def accept(self, visitor, param):
        return visitor.visit_NumberLiteral(self, param)


@dataclass
class StringLiteral(Node):
    value: str
    line: int

    def accept(self, visitor, param):
        return visitor.visit_StringLiteral(self, param)


@dataclass
class BooleanLiteral(Node):
    value: bool
    line: int

    def accept(self, visitor, param):
        return visitor.visit_BooleanLiteral(self, param)


@dataclass
class NullLiteral(Node):
    line: int

    def accept(self, visitor, param):
        return visitor.visit_NullLiteral(self, param)


@dataclass
class UndefinedLiteral(Node):
    line: int

    def accept(self, visitor, param):
        return visitor.visit_UndefinedLiteral(self, param)


@dataclass
class ArrayLiteral(Node):
    elements: list[Node]
    line: int

    def accept(self, visitor, param):
        return visitor.visit_ArrayLiteral(self, param)


@dataclass
class ObjectLiteral(Node):
    properties: list[tuple[str, Node]]
    line: int

    def accept(self, visitor, param):
        return visitor.visit_ObjectLiteral(self, param)


@dataclass
class ArrowFunction(Node):
    params: list[str]
    body: Node | list[Node]
    line: int

    def accept(self, visitor, param):
        return visitor.visit_ArrowFunction(self, param)


@dataclass
class TernaryExpr(Node):
    condition: Node
    consequent: Node
    alternate: Node
    line: int

    def accept(self, visitor, param):
        return visitor.visit_TernaryExpr(self, param)
