grammar JSTypeChecker;

// ─── Parser Rules ───────────────────────────────────────────────────────────

program
    : statementList EOF
    ;

statementList
    : statement*
    ;

statement
    : varDeclaration
    | functionDeclaration
    | ifStatement
    | whileStatement
    | forStatement
    | returnStatement
    | expressionStatement
    ;

varDeclaration
    : (LET | CONST) IDENTIFIER ('=' expression)? ';'
    ;

functionDeclaration
    : FUNCTION IDENTIFIER '(' paramList? ')' block
    ;

paramList
    : IDENTIFIER (',' IDENTIFIER)*
    ;

block
    : '{' statementList '}'
    ;

ifStatement
    : IF '(' expression ')' block (ELSE block)?
    ;

whileStatement
    : WHILE '(' expression ')' block
    ;

forStatement
    : FOR '(' forInit? ';' expression? ';' expression? ')' block
    ;

forInit
    : LET IDENTIFIER '=' expression
    | expression
    ;

returnStatement
    : RETURN expression? ';'
    ;

expressionStatement
    : expression ';'
    ;

// ─── Expressions (precedence from low to high) ─────────────────────────────

expression
    : assignmentExpression
    ;

assignmentExpression
    : ternaryExpression '=' assignmentExpression
    | ternaryExpression
    ;

ternaryExpression
    : logicalOrExpression '?' ternaryExpression ':' ternaryExpression
    | logicalOrExpression
    ;

logicalOrExpression
    : logicalAndExpression ('||' logicalAndExpression)*
    ;

logicalAndExpression
    : equalityExpression ('&&' equalityExpression)*
    ;

equalityExpression
    : relationalExpression (('===' | '!==') relationalExpression)*
    ;

relationalExpression
    : additiveExpression (('<' | '>' | '<=' | '>=') additiveExpression)*
    ;

additiveExpression
    : multiplicativeExpression (('+' | '-') multiplicativeExpression)*
    ;

multiplicativeExpression
    : unaryExpression (('*' | '/' | '%') unaryExpression)*
    ;

unaryExpression
    : '!' unaryExpression
    | '-' unaryExpression
    | TYPEOF unaryExpression
    | postfixExpression
    ;

postfixExpression
    : primaryExpression (callOrMember)*
    ;

callOrMember
    : '(' argumentList? ')'     // function call
    | '.' IDENTIFIER            // member access
    ;

argumentList
    : expression (',' expression)*
    ;

primaryExpression
    : NUMBER
    | STRING
    | TRUE
    | FALSE
    | NULL
    | UNDEFINED
    | IDENTIFIER
    | arrayLiteral
    | objectLiteral
    | arrowFunction
    | '(' expression ')'
    ;

arrayLiteral
    : '[' (expression (',' expression)*)? ']'
    ;

objectLiteral
    : '{' (propertyAssignment (',' propertyAssignment)*)? '}'
    ;

propertyAssignment
    : (IDENTIFIER | STRING) ':' expression
    ;

arrowFunction
    : '(' paramList? ')' '=>' arrowBody
    ;

arrowBody
    : block
    | expression
    ;

// ─── Lexer Rules ────────────────────────────────────────────────────────────

// Keywords
LET         : 'let';
CONST       : 'const';
FUNCTION    : 'function';
RETURN      : 'return';
IF          : 'if';
ELSE        : 'else';
WHILE       : 'while';
FOR         : 'for';
TRUE        : 'true';
FALSE       : 'false';
NULL        : 'null';
UNDEFINED   : 'undefined';
TYPEOF      : 'typeof';

// Literals
NUMBER
    : [0-9]+ ('.' [0-9]+)?
    ;

STRING
    : '"' (~["\\\r\n] | '\\' .)* '"'
    | '\'' (~['\\\r\n] | '\\' .)* '\''
    ;

IDENTIFIER
    : [a-zA-Z_$] [a-zA-Z0-9_$]*
    ;

// Whitespace and comments
WS          : [ \t\r\n]+ -> skip;
LINE_COMMENT: '//' ~[\r\n]* -> skip;
BLOCK_COMMENT: '/*' .*? '*/' -> skip;
