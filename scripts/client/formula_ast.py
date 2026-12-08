"""Lossless numeric literals and explicit context dependencies for CN formulas.

Syntax compilation only. No Python/JS eval, guessed property defaults or claim
that recognizing a function name verifies its native arithmetic semantics.
"""
import re

TOKEN = re.compile(r'\s*(?:(\d+(?:\.\d*)?|\.\d+)|([A-Za-z_][A-Za-z_0-9]*)|(>=|<=|==|!=|&&|\|\||[+*/(),.\[\]<>!=\-]))')
PRECEDENCE = {'||': 1, '&&': 2, '=': 3, '==': 3, '!=': 3, '>': 3, '<': 3,
              '>=': 3, '<=': 3, '+': 4, '-': 4, '*': 5, '/': 5}


class FormulaSyntaxError(ValueError):
    pass


def compile_formula(expression):
    if not isinstance(expression, str) or not expression.strip():
        raise FormulaSyntaxError('empty formula')
    tokens = []
    position = 0
    while position < len(expression.rstrip()):
        match = TOKEN.match(expression, position)
        if not match:
            raise FormulaSyntaxError(f'unsupported token at {position}')
        number, name, operator = match.groups()
        tokens.append(('number' if number is not None else 'name' if name else 'operator',
                       number if number is not None else name or operator))
        position = match.end()
    index = 0
    parameters, functions, dependencies, runtime_symbols = set(), set(), [], set()

    def peek():
        return tokens[index][1] if index < len(tokens) else None

    def take(expected=None):
        nonlocal index
        if index >= len(tokens) or (expected is not None and peek() != expected):
            raise FormulaSyntaxError(f'expected {expected or "operand"}, got {peek()}')
        token = tokens[index]
        index += 1
        return token

    def parse(minimum=0):
        kind, value = take()
        if value in ('+', '-', '!'):
            left = {'type': 'unary', 'operator': value, 'operand': parse(6)}
        elif value == '(':
            left = parse()
            take(')')
        elif kind == 'number':
            left = {'type': 'number', 'literal': value}
        elif kind == 'name':
            if peek() == '(':
                take('(')
                args = []
                if peek() != ')':
                    while True:
                        args.append(parse())
                        if peek() != ',':
                            break
                        take(',')
                take(')')
                functions.add(value)
                left = {'type': 'call', 'function': value, 'arguments': args}
            elif peek() == '.':
                take('.')
                prop_kind, prop = take()
                if value not in ('self', 'source', 'target', 'sourceplayer') or prop_kind != 'name':
                    raise FormulaSyntaxError('unknown context/property reference')
                subscript = None
                if peek() == '[':
                    take('[')
                    subscript = parse()
                    take(']')
                left = {'type': 'property', 'context': value, 'property': prop, 'index': subscript}
                if left not in dependencies:
                    dependencies.append(left)
            elif re.fullmatch('[A-Z]', value):
                parameters.add(value)
                left = {'type': 'parameter', 'name': value}
            elif value == 'RANDOM':
                runtime_symbols.add(value)
                left = {'type': 'runtime-symbol', 'name': value}
            else:
                raise FormulaSyntaxError(f'unbound symbol {value}')
        else:
            raise FormulaSyntaxError(f'unexpected operand {value}')
        while peek() in PRECEDENCE and PRECEDENCE[peek()] >= minimum:
            operator = take()[1]
            right = parse(PRECEDENCE[operator] + 1)
            left = {'type': 'binary', 'operator': operator, 'left': left, 'right': right}
        return left

    ast = parse()
    if index != len(tokens):
        raise FormulaSyntaxError(f'trailing token {peek()}')
    return {'ast': ast, 'parameters': sorted(parameters), 'functions': sorted(functions),
            'runtimeSymbols': sorted(runtime_symbols),
            'contextDependencies': dependencies, 'syntaxReady': True,
            'runtimeReady': False, 'numericSemantics': 'requires-current-native-binding'}
