import unittest
from client.formula_ast import compile_formula, FormulaSyntaxError


class FormulaAstTests(unittest.TestCase):
    def test_precedence_and_associativity(self):
        ast = compile_formula('A+B*C/10000-D')['ast']
        self.assertEqual(ast['operator'], '-')
        self.assertEqual(ast['left']['operator'], '+')
        self.assertEqual(ast['left']['right']['operator'], '/')
        self.assertEqual(ast['left']['right']['left']['operator'], '*')

    def test_contexts_and_symbolic_indices_are_not_substituted(self):
        result = compile_formula('IF(source.HERO_GRADE>=1,Q,0)+sourceplayer.ELEMENT_LAYERS[M]')
        self.assertEqual(result['parameters'], ['M', 'Q'])
        self.assertEqual(result['functions'], ['IF'])
        self.assertEqual(result['contextDependencies'][1], {
            'type': 'property', 'context': 'sourceplayer', 'property': 'ELEMENT_LAYERS',
            'index': {'type': 'parameter', 'name': 'M'}})
        self.assertFalse(result['runtimeReady'])

    def test_decimal_literals_and_random_identity_are_preserved(self):
        result = compile_formula('IF(RANDOM>0.1234567890123456789,A,-2)')
        self.assertEqual(result['runtimeSymbols'], ['RANDOM'])
        self.assertEqual(result['ast']['arguments'][0]['right']['literal'], '0.1234567890123456789')

    def test_unknown_precedence_and_malformed_input_fail(self):
        for expression in ('A&F>0', 'A;exit()', 'self.ATK[', 'IF(A,B,C))', 'A B', 'unknown.ATK[0]'):
            with self.subTest(expression=expression), self.assertRaises(FormulaSyntaxError):
                compile_formula(expression)


if __name__ == '__main__':
    unittest.main()
