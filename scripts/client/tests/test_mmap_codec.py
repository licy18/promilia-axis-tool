import io
import struct
import sys
import unittest
from pathlib import Path
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from client.formats import FormatError
from client.mmap_codec import decode_stream, unwrap_keys, xor_span


class MMapCodecTest(unittest.TestCase):
    def test_scalar_native_index_and_chunk_boundaries(self):
        keys = bytes((i*31+i//256) % 256 for i in range(4096))
        data = bytes(range(256))*37
        for start in [0, 4093, 8192, 1048571, 2**32-7]:
            expected = bytes(b ^ keys[((start+i)+keys[((start+i)>>12)&255])&4095] for i,b in enumerate(data))
            self.assertEqual(xor_span(data, keys, start), expected)
            self.assertEqual(xor_span(data[:123], keys, start)+xor_span(data[123:], keys, start+123), expected)

    def test_envelope_decode_and_rejection(self):
        aes_key, iv = bytes(range(32)), bytes(range(16))
        keys = bytes(range(256))*16
        encrypted = AES.new(aes_key,AES.MODE_CBC,iv).encrypt(pad(keys,16))
        header = struct.pack('<II',1,len(encrypted))+encrypted
        payload = b'client-source-data'*1000
        raw = header+xor_span(payload,keys,4120)
        output = io.BytesIO()
        report = decode_stream(io.BytesIO(raw),output,aes_key,iv,123)
        self.assertEqual(output.getvalue(),payload)
        self.assertFalse(report['structuredTablesReady'])
        for bad in [header[:-1], b'\x02'+header[1:], header[:8]+bytes([header[8]^1])+header[9:4119]+bytes([header[4119]^1])+header[4120:]]:
            with self.assertRaises(FormatError):
                unwrap_keys(bad,aes_key,iv)


if __name__ == '__main__':
    unittest.main()
