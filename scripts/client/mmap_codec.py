"""MMapXorWR v1 envelope, recovered from current CN native read code.

AES-CBC/PKCS7 unwraps a 4096-byte key table. Payload XOR uses absolute
physical stream position, including the 4120-byte consumed envelope.
This is a container decoder, not a table schema or combat implementation.
"""
import struct
import numpy as np
from Crypto.Cipher import AES
from Crypto.Util.Padding import unpad
from .formats import FormatError

HEADER_SIZE = 4120


def unwrap_keys(header: bytes, aes_key: bytes, aes_iv: bytes) -> bytes:
    if len(header) != HEADER_SIZE:
        raise FormatError('truncated mmap envelope header')
    version, length = struct.unpack_from('<II', header)
    if version != 1 or length != 4112:
        raise FormatError('unsupported mmap envelope version/key length')
    try:
        keys = unpad(AES.new(aes_key, AES.MODE_CBC, aes_iv).decrypt(header[8:8+length]), 16)
    except ValueError as error:
        raise FormatError('mmap AES key envelope rejected') from error
    if len(keys) != 4096:
        raise FormatError('mmap key table must contain 4096 bytes')
    return keys


def xor_span(data: bytes, keys: bytes, physical_position: int) -> bytes:
    if len(keys) != 4096 or physical_position < 0:
        raise FormatError('invalid mmap key table or position')
    positions = np.arange(len(data), dtype=np.uint64) + physical_position
    table = np.frombuffer(keys, dtype=np.uint8)
    indices = (positions + table[(positions >> 12) & 255]) & 4095
    return (np.frombuffer(data, dtype=np.uint8) ^ table[indices]).tobytes()


def decode_stream(source, target, aes_key: bytes, aes_iv: bytes, chunk_size=1048576):
    if chunk_size <= 0:
        raise FormatError('invalid mmap chunk size')
    keys = unwrap_keys(source.read(HEADER_SIZE), aes_key, aes_iv)
    position = HEADER_SIZE
    while data := source.read(chunk_size):
        target.write(xor_span(data, keys, position))
        position += len(data)
    return {'format': 'azpr-mmap-xor-v1', 'headerBytes': HEADER_SIZE,
            'sourceBytes': position, 'decodedBytes': position-HEADER_SIZE,
            'structuredTablesReady': False, 'runtimeReady': False}
