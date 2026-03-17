from antlr4 import CommonTokenStream, InputStream
from antlr4.error.ErrorListener import ErrorListener

from ...gen.JSTypeCheckerLexer import JSTypeCheckerLexer
from ...gen.JSTypeCheckerParser import JSTypeCheckerParser
from ...gen.JSTypeCheckerVisitor import JSTypeCheckerVisitor

from ..ast.program import Program
from ..ast.statements import (
    VarDeclaration, Assignment, FunctionDeclaration, ReturnStatement,
    IfStatement, WhileStatement, ForStatement, ExpressionStatement,
)
from ..ast.expressions import (
    BinaryExpr, UnaryExpr, TypeofExpr, CallExpr, MemberExpr,
    Identifier, NumberLiteral, StringLiteral, BooleanLiteral,
    NullLiteral, UndefinedLiteral, ArrayLiteral, ObjectLiteral,
    ArrowFunction, TernaryExpr,
)


class _CollectingErrorListener(ErrorListener):
    """Collects syntax errors instead of printing them."""

    def __init__(self):
        super().__init__()
        self.errors: list[str] = []

    def syntaxError(self, recognizer, offendingSymbol, line, column, msg, e):
        self.errors.append(f"line {line}:{column} {msg}")


class JSSyntaxError(Exception):
    """Raised when the source contains syntax errors."""

    def __init__(self, errors: list[str]):
        self.errors = errors
        super().__init__("\n".join(errors))


class ASTBuildingVisitor(JSTypeCheckerVisitor):
    """Transforms ANTLR parse tree into custom AST nodes."""

    # ── Program / statements ─────────────────────────────────────────────

    def visitProgram(self, ctx: JSTypeCheckerParser.ProgramContext):
        stmts = self._visit_statement_list(ctx.statementList())
        return Program(statements=stmts)

    def _visit_statement_list(self, ctx: JSTypeCheckerParser.StatementListContext):
        return [self.visit(s) for s in ctx.statement()]

    def visitStatement(self, ctx: JSTypeCheckerParser.StatementContext):
        return self.visit(ctx.getChild(0))

    # ── Variable declaration ─────────────────────────────────────────────

    def visitVarDeclaration(self, ctx: JSTypeCheckerParser.VarDeclarationContext):
        kind = ctx.getChild(0).getText()  # "let" or "const"
        name = ctx.IDENTIFIER().getText()
        init = self.visit(ctx.expression()) if ctx.expression() else None
        return VarDeclaration(kind=kind, name=name, init=init, line=ctx.start.line)

    # ── Function declaration ─────────────────────────────────────────────

    def visitFunctionDeclaration(self, ctx: JSTypeCheckerParser.FunctionDeclarationContext):
        name = ctx.IDENTIFIER().getText()
        params = self._visit_param_list(ctx.paramList()) if ctx.paramList() else []
        body = self._visit_block(ctx.block())
        return FunctionDeclaration(name=name, params=params, body=body, line=ctx.start.line)

    def _visit_param_list(self, ctx: JSTypeCheckerParser.ParamListContext):
        return [ident.getText() for ident in ctx.IDENTIFIER()]

    def _visit_block(self, ctx: JSTypeCheckerParser.BlockContext):
        return self._visit_statement_list(ctx.statementList())

    # ── If / While / For ─────────────────────────────────────────────────

    def visitIfStatement(self, ctx: JSTypeCheckerParser.IfStatementContext):
        condition = self.visit(ctx.expression())
        then_block = self._visit_block(ctx.block(0))
        else_block = self._visit_block(ctx.block(1)) if ctx.block(1) else None
        return IfStatement(
            condition=condition, then_block=then_block,
            else_block=else_block, line=ctx.start.line,
        )

    def visitWhileStatement(self, ctx: JSTypeCheckerParser.WhileStatementContext):
        condition = self.visit(ctx.expression())
        body = self._visit_block(ctx.block())
        return WhileStatement(condition=condition, body=body, line=ctx.start.line)

    def visitForStatement(self, ctx: JSTypeCheckerParser.ForStatementContext):
        init = self.visit(ctx.forInit()) if ctx.forInit() else None
        # The grammar has: forInit? ';' expression? ';' expression?
        # expression(0) is the condition, expression(1) is the update
        exprs = ctx.expression()
        condition = self.visit(exprs[0]) if len(exprs) > 0 else None
        update = self.visit(exprs[1]) if len(exprs) > 1 else None
        body = self._visit_block(ctx.block())
        return ForStatement(
            init=init, condition=condition, update=update,
            body=body, line=ctx.start.line,
        )

    def visitForInit(self, ctx: JSTypeCheckerParser.ForInitContext):
        if ctx.LET():
            name = ctx.IDENTIFIER().getText()
            init_expr = self.visit(ctx.expression())
            return VarDeclaration(kind="let", name=name, init=init_expr, line=ctx.start.line)
        return self.visit(ctx.expression())

    # ── Return / Expression statement ────────────────────────────────────

    def visitReturnStatement(self, ctx: JSTypeCheckerParser.ReturnStatementContext):
        value = self.visit(ctx.expression()) if ctx.expression() else None
        return ReturnStatement(value=value, line=ctx.start.line)

    def visitExpressionStatement(self, ctx: JSTypeCheckerParser.ExpressionStatementContext):
        expr = self.visit(ctx.expression())
        return ExpressionStatement(expression=expr, line=ctx.start.line)

    # ── Expressions ──────────────────────────────────────────────────────

    def visitExpression(self, ctx: JSTypeCheckerParser.ExpressionContext):
        return self.visit(ctx.assignmentExpression())

    def visitAssignmentExpression(self, ctx: JSTypeCheckerParser.AssignmentExpressionContext):
        if ctx.getChildCount() == 3:
            # target '=' value
            target = self.visit(ctx.ternaryExpression())
            value = self.visit(ctx.assignmentExpression())
            return Assignment(target=target, value=value, line=ctx.start.line)
        return self.visit(ctx.ternaryExpression())

    def visitTernaryExpression(self, ctx: JSTypeCheckerParser.TernaryExpressionContext):
        if ctx.getChildCount() == 5:
            condition = self.visit(ctx.logicalOrExpression())
            consequent = self.visit(ctx.ternaryExpression(0))
            alternate = self.visit(ctx.ternaryExpression(1))
            return TernaryExpr(
                condition=condition, consequent=consequent,
                alternate=alternate, line=ctx.start.line,
            )
        return self.visit(ctx.logicalOrExpression())

    def _visit_binary_chain(self, children, line):
        """Build left-associative BinaryExpr from a chain like: expr (op expr)*"""
        result = self.visit(children[0])
        i = 1
        while i < len(children):
            op = children[i].getText()
            right = self.visit(children[i + 1])
            result = BinaryExpr(op=op, left=result, right=right, line=line)
            i += 2
        return result

    def visitLogicalOrExpression(self, ctx: JSTypeCheckerParser.LogicalOrExpressionContext):
        return self._visit_binary_chain(ctx.children, ctx.start.line)

    def visitLogicalAndExpression(self, ctx: JSTypeCheckerParser.LogicalAndExpressionContext):
        return self._visit_binary_chain(ctx.children, ctx.start.line)

    def visitEqualityExpression(self, ctx: JSTypeCheckerParser.EqualityExpressionContext):
        return self._visit_binary_chain(ctx.children, ctx.start.line)

    def visitRelationalExpression(self, ctx: JSTypeCheckerParser.RelationalExpressionContext):
        return self._visit_binary_chain(ctx.children, ctx.start.line)

    def visitAdditiveExpression(self, ctx: JSTypeCheckerParser.AdditiveExpressionContext):
        return self._visit_binary_chain(ctx.children, ctx.start.line)

    def visitMultiplicativeExpression(self, ctx: JSTypeCheckerParser.MultiplicativeExpressionContext):
        return self._visit_binary_chain(ctx.children, ctx.start.line)

    # ── Unary ────────────────────────────────────────────────────────────

    def visitUnaryExpression(self, ctx: JSTypeCheckerParser.UnaryExpressionContext):
        if ctx.getChildCount() == 2:
            op_text = ctx.getChild(0).getText()
            operand = self.visit(ctx.unaryExpression())
            if op_text == "typeof":
                return TypeofExpr(operand=operand, line=ctx.start.line)
            return UnaryExpr(op=op_text, operand=operand, line=ctx.start.line)
        return self.visit(ctx.postfixExpression())

    # ── Postfix (calls and member access) ────────────────────────────────

    def visitPostfixExpression(self, ctx: JSTypeCheckerParser.PostfixExpressionContext):
        result = self.visit(ctx.primaryExpression())
        for suffix in ctx.callOrMember():
            result = self._apply_suffix(result, suffix)
        return result

    def _apply_suffix(self, base, ctx: JSTypeCheckerParser.CallOrMemberContext):
        if ctx.argumentList() is not None or ctx.getText().startswith("("):
            # Function call
            args = []
            if ctx.argumentList():
                args = [self.visit(e) for e in ctx.argumentList().expression()]
            return CallExpr(callee=base, args=args, line=ctx.start.line)
        else:
            # Member access: '.' IDENTIFIER
            prop = ctx.IDENTIFIER().getText()
            return MemberExpr(object=base, property=prop, line=ctx.start.line)

    # ── Primary expressions ──────────────────────────────────────────────

    def visitPrimaryExpression(self, ctx: JSTypeCheckerParser.PrimaryExpressionContext):
        if ctx.NUMBER():
            return NumberLiteral(value=float(ctx.NUMBER().getText()), line=ctx.start.line)
        if ctx.STRING():
            return StringLiteral(value=self._strip_quotes(ctx.STRING().getText()), line=ctx.start.line)
        if ctx.TRUE():
            return BooleanLiteral(value=True, line=ctx.start.line)
        if ctx.FALSE():
            return BooleanLiteral(value=False, line=ctx.start.line)
        if ctx.NULL():
            return NullLiteral(line=ctx.start.line)
        if ctx.UNDEFINED():
            return UndefinedLiteral(line=ctx.start.line)
        if ctx.IDENTIFIER():
            return Identifier(name=ctx.IDENTIFIER().getText(), line=ctx.start.line)
        if ctx.arrayLiteral():
            return self.visit(ctx.arrayLiteral())
        if ctx.objectLiteral():
            return self.visit(ctx.objectLiteral())
        if ctx.arrowFunction():
            return self.visit(ctx.arrowFunction())
        # Parenthesised expression: '(' expression ')'
        if ctx.expression():
            return self.visit(ctx.expression())
        return None

    # ── Compound literals ────────────────────────────────────────────────

    def visitArrayLiteral(self, ctx: JSTypeCheckerParser.ArrayLiteralContext):
        elements = [self.visit(e) for e in ctx.expression()]
        return ArrayLiteral(elements=elements, line=ctx.start.line)

    def visitObjectLiteral(self, ctx: JSTypeCheckerParser.ObjectLiteralContext):
        props = [self.visit(p) for p in ctx.propertyAssignment()]
        return ObjectLiteral(properties=props, line=ctx.start.line)

    def visitPropertyAssignment(self, ctx: JSTypeCheckerParser.PropertyAssignmentContext):
        if ctx.IDENTIFIER():
            key = ctx.IDENTIFIER().getText()
        else:
            key = self._strip_quotes(ctx.STRING().getText())
        value = self.visit(ctx.expression())
        return (key, value)

    # ── Arrow function ───────────────────────────────────────────────────

    def visitArrowFunction(self, ctx: JSTypeCheckerParser.ArrowFunctionContext):
        params = self._visit_param_list(ctx.paramList()) if ctx.paramList() else []
        body_ctx = ctx.arrowBody()
        if body_ctx.block():
            body = self._visit_block(body_ctx.block())
        else:
            body = self.visit(body_ctx.expression())
        return ArrowFunction(params=params, body=body, line=ctx.start.line)

    # ── Helpers ──────────────────────────────────────────────────────────

    @staticmethod
    def _strip_quotes(text: str) -> str:
        if len(text) >= 2 and text[0] in ('"', "'") and text[-1] == text[0]:
            return text[1:-1]
        return text


def parse(source: str) -> Program:
    """Parse JavaScript source code into a Program AST."""
    input_stream = InputStream(source)
    lexer = JSTypeCheckerLexer(input_stream)

    error_listener = _CollectingErrorListener()
    lexer.removeErrorListeners()
    lexer.addErrorListener(error_listener)

    stream = CommonTokenStream(lexer)
    parser = JSTypeCheckerParser(stream)
    parser.removeErrorListeners()
    parser.addErrorListener(error_listener)

    tree = parser.program()

    if error_listener.errors:
        raise JSSyntaxError(error_listener.errors)

    visitor = ASTBuildingVisitor()
    return visitor.visit(tree)
