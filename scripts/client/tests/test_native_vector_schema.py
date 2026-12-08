import unittest
from client.native_vector_schema import vector_getter_offset,primitive_getter_binding,object_identity_getter_binding


class VectorGetterTest(unittest.TestCase):
    def identity_body(self):
        return [('mov','edx, dword ptr [rdi]'),('xor','r9d, r9d'),('xor','r8d, r8d'),('call','0x33f0880'),
                ('movsd','xmm0, qword ptr [rax]'),('mov','eax, dword ptr [rax + 8]'),
                ('movsd','qword ptr [rbx], xmm0'),('mov','dword ptr [rbx + 8], eax'),('ret','')]

    def test_identity_reader_requires_packed_return_and_exact_reader(self):
        body=self.identity_body()
        self.assertEqual(object_identity_getter_binding(body)['offset'],0)
        body[3]=('call','0x6a6d0a0')
        self.assertIsNone(object_identity_getter_binding(body))
        body=self.identity_body();body[5]=('mov','eax, dword ptr [rax + 4]')
        self.assertIsNone(object_identity_getter_binding(body))

    def test_identity_reader_never_crosses_return_or_padding(self):
        body=self.identity_body()
        self.assertIsNone(object_identity_getter_binding(body[:-1]))
        self.assertIsNone(object_identity_getter_binding([('ret','')]+body))
        self.assertIsNone(object_identity_getter_binding([('int3','')]+body))
        self.assertEqual(object_identity_getter_binding(body+body)['readerRva'],0x33f0880)
    def test_fixed_vector_uses_its_own_reader_and_stays_within_return(self):
        body=[('mov','r8d, 0x18'),('mov','edx, dword ptr [rdi]'),('call','0x6a6d0a0'),('ret','')]
        self.assertEqual(vector_getter_offset(body+self.body(),0x6a6d0a0),24)
        self.assertIsNone(vector_getter_offset(body))
    def body(self):
        return [('mov','r8d, 0xc'),('mov','edx, dword ptr [rdi]'),('call','0x6a6e7b0'),('ret','')]

    def test_adjacent_getter_is_not_part_of_this_function(self):
        self.assertEqual(vector_getter_offset(self.body()+self.body()),12)

    def test_missing_return_wrong_reader_or_ambiguous_selector_stays_unresolved(self):
        self.assertIsNone(vector_getter_offset(self.body()[:-1]))
        x=self.body();x[2]=('call','0x123');self.assertIsNone(vector_getter_offset(x))
        self.assertIsNone(vector_getter_offset([('xor','r8d, r8d')]+self.body()))

    def test_zero_and_decimal_offsets(self):
        x=self.body();x[0]=('xor','r8d, r8d');self.assertEqual(vector_getter_offset(x),0)
        x[0]=('mov','r8d, 24');self.assertEqual(vector_getter_offset(x),24)

    def test_typed_primitive_tail_uses_reader_identity_and_preserves_offset(self):
        body=[('mov','ebx, dword ptr [rbx]'),('mov','edx, 0x119'),('mov','ecx, ebx'),('jmp','rax'),('jmp','0x6a6ac30')]
        self.assertEqual(primitive_getter_binding(body+body,'bool')['offset'],281)
        self.assertIsNone(primitive_getter_binding(body,'float'))
        self.assertIsNone(primitive_getter_binding(body[:-1],'bool'))
        self.assertIsNone(primitive_getter_binding([('ret','')]+body,'bool'))
        body[-1]=('jmp','0x6a6d760')
        self.assertEqual(primitive_getter_binding(body,'uint')['readerRva'],0x6a6d760)
        self.assertIsNone(primitive_getter_binding(body,'long'))


if __name__=='__main__':unittest.main()
