"""Tests that the parser correctly transforms JS source into AST nodes."""
import unittest

from JSTypeChecker.src.parser.parse_to_ast import parse
from JSTypeChecker.src.ast.statements import (
    VarDeclaration, FunctionDeclaration, IfStatement, ExpressionStatement,
    ReturnStatement,
)
from JSTypeChecker.src.ast.expressions import (
    BinaryExpr, CallExpr, NumberLiteral, StringLiteral,
    Identifier, ArrowFunction, ArrayLiteral, ObjectLiteral,
    BooleanLiteral, UnaryExpr, TernaryExpr, MemberExpr,
)


class TestParseVarDeclaration(unittest.TestCase):
    def test_parse_let_number(self):
        program = parse("let x = 42;")
        self.assertEqual(len(program.statements), 1)
        stmt = program.statements[0]
        self.assertIsInstance(stmt, VarDeclaration)
        self.assertEqual(stmt.kind, "let")
        self.assertEqual(stmt.name, "x")
        self.assertIsInstance(stmt.init, NumberLiteral)
        self.assertEqual(stmt.init.value, 42.0)

    def test_parse_const_string(self):
        program = parse('const s = "hi";')
        stmt = program.statements[0]
        self.assertIsInstance(stmt, VarDeclaration)
        self.assertEqual(stmt.kind, "const")
        self.assertEqual(stmt.name, "s")
        self.assertIsInstance(stmt.init, StringLiteral)
        self.assertEqual(stmt.init.value, "hi")

    def test_parse_let_no_init(self):
        program = parse("let y;")
        stmt = program.statements[0]
        self.assertIsInstance(stmt, VarDeclaration)
        self.assertIsNone(stmt.init)


class TestParseExpressions(unittest.TestCase):
    def test_parse_binary_add(self):
        program = parse("let r = x + y;")
        stmt = program.statements[0]
        self.assertIsInstance(stmt.init, BinaryExpr)
        self.assertEqual(stmt.init.op, "+")

    def test_parse_function_call(self):
        program = parse("f(1, 2);")
        stmt = program.statements[0]
        self.assertIsInstance(stmt, ExpressionStatement)
        call = stmt.expression
        self.assertIsInstance(call, CallExpr)
        self.assertEqual(len(call.args), 2)

    def test_parse_member_access(self):
        program = parse("let v = obj.prop;")
        stmt = program.statements[0]
        self.assertIsInstance(stmt.init, MemberExpr)
        self.assertEqual(stmt.init.property, "prop")

    def test_parse_array_literal(self):
        program = parse("let a = [1, 2, 3];")
        stmt = program.statements[0]
        self.assertIsInstance(stmt.init, ArrayLiteral)
        self.assertEqual(len(stmt.init.elements), 3)

    def test_parse_object_literal(self):
        program = parse('let o = { x: 1, y: "hi" };')
        stmt = program.statements[0]
        self.assertIsInstance(stmt.init, ObjectLiteral)
        self.assertEqual(len(stmt.init.properties), 2)
        self.assertEqual(stmt.init.properties[0][0], "x")

    def test_parse_unary_not(self):
        program = parse("let b = !true;")
        stmt = program.statements[0]
        self.assertIsInstance(stmt.init, UnaryExpr)
        self.assertEqual(stmt.init.op, "!")

    def test_parse_ternary(self):
        program = parse("let v = x ? 1 : 2;")
        stmt = program.statements[0]
        self.assertIsInstance(stmt.init, TernaryExpr)


class TestParseStatements(unittest.TestCase):
    def test_parse_if_else(self):
        program = parse("if (x) { let a = 1; } else { let b = 2; }")
        stmt = program.statements[0]
        self.assertIsInstance(stmt, IfStatement)
        self.assertEqual(len(stmt.then_block), 1)
        self.assertIsNotNone(stmt.else_block)
        self.assertEqual(len(stmt.else_block), 1)

    def test_parse_function_decl(self):
        program = parse("function foo(a, b) { return a; }")
        stmt = program.statements[0]
        self.assertIsInstance(stmt, FunctionDeclaration)
        self.assertEqual(stmt.name, "foo")
        self.assertEqual(stmt.params, ["a", "b"])
        self.assertEqual(len(stmt.body), 1)
        self.assertIsInstance(stmt.body[0], ReturnStatement)

    def test_parse_arrow_function(self):
        program = parse("let f = (x) => x + 1;")
        stmt = program.statements[0]
        self.assertIsInstance(stmt.init, ArrowFunction)
        self.assertEqual(stmt.init.params, ["x"])


class TestParseSyntaxError(unittest.TestCase):
    def test_syntax_error_raises(self):
        from JSTypeChecker.src.parser.parse_to_ast import JSSyntaxError
        with self.assertRaises(JSSyntaxError):
            parse("let = ;")


if __name__ == "__main__":
    unittest.main()
