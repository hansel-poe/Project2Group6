from abc import ABC, abstractmethod


class Visitor(ABC):
    """Abstract visitor with dispatch method and abstract visit_* methods."""

    def visit(self, node, param=None):
        return node.accept(self, param)

    # --- Statement visitors ---
    @abstractmethod
    def visit_Program(self, node, param): ...

    @abstractmethod
    def visit_VarDeclaration(self, node, param): ...

    @abstractmethod
    def visit_Assignment(self, node, param): ...

    @abstractmethod
    def visit_FunctionDeclaration(self, node, param): ...

    @abstractmethod
    def visit_ReturnStatement(self, node, param): ...

    @abstractmethod
    def visit_IfStatement(self, node, param): ...

    @abstractmethod
    def visit_WhileStatement(self, node, param): ...

    @abstractmethod
    def visit_ForStatement(self, node, param): ...

    @abstractmethod
    def visit_ExpressionStatement(self, node, param): ...

    # --- Expression visitors ---
    @abstractmethod
    def visit_BinaryExpr(self, node, param): ...

    @abstractmethod
    def visit_UnaryExpr(self, node, param): ...

    @abstractmethod
    def visit_CallExpr(self, node, param): ...

    @abstractmethod
    def visit_MemberExpr(self, node, param): ...

    @abstractmethod
    def visit_Identifier(self, node, param): ...

    @abstractmethod
    def visit_NumberLiteral(self, node, param): ...

    @abstractmethod
    def visit_StringLiteral(self, node, param): ...

    @abstractmethod
    def visit_BooleanLiteral(self, node, param): ...

    @abstractmethod
    def visit_NullLiteral(self, node, param): ...

    @abstractmethod
    def visit_UndefinedLiteral(self, node, param): ...

    @abstractmethod
    def visit_ArrayLiteral(self, node, param): ...

    @abstractmethod
    def visit_ObjectLiteral(self, node, param): ...

    @abstractmethod
    def visit_ArrowFunction(self, node, param): ...

    @abstractmethod
    def visit_TernaryExpr(self, node, param): ...

    @abstractmethod
    def visit_TypeofExpr(self, node, param): ...
