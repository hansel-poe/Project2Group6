from __future__ import annotations
from dataclasses import dataclass, field


@dataclass
class TypeInfo:
    """Represents a type in the type system."""
    kind: str  # "number", "string", "boolean", "null", "undefined",
               # "function", "array", "object", "union", "any", "void"
    element_type: TypeInfo | None = None          # For arrays
    properties: dict[str, TypeInfo] | None = None  # For objects
    param_types: list[TypeInfo] | None = None      # For functions
    return_type: TypeInfo | None = None            # For functions
    union_types: list[TypeInfo] | None = None      # For union types

    def __str__(self) -> str:
        if self.kind == "array":
            return f"{self.element_type}[]"
        if self.kind == "function":
            params = ", ".join(str(p) for p in (self.param_types or []))
            return f"({params}) => {self.return_type}"
        if self.kind == "union":
            return " | ".join(str(t) for t in (self.union_types or []))
        return self.kind


# Singleton type constants
NUMBER = TypeInfo(kind="number")
STRING = TypeInfo(kind="string")
BOOLEAN = TypeInfo(kind="boolean")
NULL = TypeInfo(kind="null")
UNDEFINED = TypeInfo(kind="undefined")
ANY = TypeInfo(kind="any")
VOID = TypeInfo(kind="void")


@dataclass
class TypeEnvironment:
    """Scoped symbol table mapping variable names to their inferred types."""
    parent: TypeEnvironment | None = None
    bindings: dict[str, TypeInfo] = field(default_factory=dict)
    is_const: dict[str, bool] = field(default_factory=dict)

    def lookup(self, name: str) -> TypeInfo | None:
        if name in self.bindings:
            return self.bindings[name]
        if self.parent:
            return self.parent.lookup(name)
        return None

    def define(self, name: str, type_info: TypeInfo, const: bool = False):
        self.bindings[name] = type_info
        self.is_const[name] = const

    def assign(self, name: str, type_info: TypeInfo) -> bool:
        """Returns False if trying to assign to a const."""
        if name in self.bindings:
            if self.is_const.get(name, False):
                return False
            self.bindings[name] = type_info
            return True
        if self.parent:
            return self.parent.assign(name, type_info)
        return False

    def child_scope(self) -> TypeEnvironment:
        return TypeEnvironment(parent=self)


@dataclass
class TypeError:
    """A type error found during analysis."""
    message: str
    line: int | None = None
    column: int | None = None

    def __str__(self):
        loc = f" at line {self.line}" if self.line else ""
        return f"TypeError{loc}: {self.message}"


@dataclass
class AnalysisResult:
    """Result of running the type checker on a program."""
    errors: list[TypeError] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    type_map: dict[str, TypeInfo] = field(default_factory=dict)

    @property
    def ok(self) -> bool:
        return len(self.errors) == 0


@dataclass
class Program:
    """Root AST node."""
    statements: list  # list of statement Nodes

    def accept(self, visitor, param):
        return visitor.visit_Program(self, param)
