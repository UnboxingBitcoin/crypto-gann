"""Just enough Nostr for the alert watcher, in plain Python (no extra packages):
secp256k1 public keys and shared secrets, and NIP-44 v2 decryption (ChaCha20 + HMAC-SHA256)."""
import base64, hashlib, hmac, struct

P = 2**256 - 2**32 - 977
N = 0xFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFEBAAEDCE6AF48A03BBFD25E8CD0364141
G = (0x79BE667EF9DCBBAC55A06295CE870B07029BFCDB2DCE28D959F2815B16F81798,
     0x483ADA7726A3C4655DA4FBFC0E1108A8FD17B448A68554199C47D08FFB10D4B8)


def _add(a, b):
    if a is None:
        return b
    if b is None:
        return a
    if a[0] == b[0] and (a[1] + b[1]) % P == 0:
        return None
    if a == b:
        l = 3 * a[0] * a[0] * pow(2 * a[1], P - 2, P) % P
    else:
        l = (b[1] - a[1]) * pow(b[0] - a[0], P - 2, P) % P
    x = (l * l - a[0] - b[0]) % P
    return x, (l * (a[0] - x) - a[1]) % P


def _mul(k, pt):
    r = None
    while k:
        if k & 1:
            r = _add(r, pt)
        pt = _add(pt, pt)
        k >>= 1
    return r


def pubkey(sk: bytes) -> str:
    """x-only public key (hex) for a 32-byte secret key."""
    return "%064x" % _mul(int.from_bytes(sk, "big") % N, G)[0]


def _lift(xhex):
    x = int(xhex, 16)
    y = pow((pow(x, 3, P) + 7) % P, (P + 1) // 4, P)
    return x, (y if y % 2 == 0 else P - y)


def _hkdf_expand(prk, info, n):
    out, t, i = b"", b"", 1
    while len(out) < n:
        t = hmac.new(prk, t + info + bytes([i]), hashlib.sha256).digest()
        out += t
        i += 1
    return out[:n]


def conversation_key(sk: bytes, pub_hex: str) -> bytes:
    shared = _mul(int.from_bytes(sk, "big") % N, _lift(pub_hex))[0].to_bytes(32, "big")
    return hmac.new(b"nip44-v2", shared, hashlib.sha256).digest()


def _rotl(v, c):
    return ((v << c) & 0xFFFFFFFF) | (v >> (32 - c))


def _chacha20(key, nonce, data):
    const = struct.unpack("<4I", b"expand 32-byte k")
    k = struct.unpack("<8I", key)
    n = struct.unpack("<3I", nonce)
    out = bytearray()
    for blk in range((len(data) + 63) // 64):
        s = list(const + k + (blk,) + n)
        x = s[:]
        for _ in range(10):
            for a, b, c, d in ((0, 4, 8, 12), (1, 5, 9, 13), (2, 6, 10, 14), (3, 7, 11, 15),
                               (0, 5, 10, 15), (1, 6, 11, 12), (2, 7, 8, 13), (3, 4, 9, 14)):
                x[a] = (x[a] + x[b]) & 0xFFFFFFFF; x[d] = _rotl(x[d] ^ x[a], 16)
                x[c] = (x[c] + x[d]) & 0xFFFFFFFF; x[b] = _rotl(x[b] ^ x[c], 12)
                x[a] = (x[a] + x[b]) & 0xFFFFFFFF; x[d] = _rotl(x[d] ^ x[a], 8)
                x[c] = (x[c] + x[d]) & 0xFFFFFFFF; x[b] = _rotl(x[b] ^ x[c], 7)
        ks = struct.pack("<16I", *[(x[i] + s[i]) & 0xFFFFFFFF for i in range(16)])
        chunk = data[blk * 64:(blk + 1) * 64]
        out += bytes(c ^ ks[i] for i, c in enumerate(chunk))
    return bytes(out)


def decrypt(payload: str, ckey: bytes) -> str:
    raw = base64.b64decode(payload)
    if raw[0] != 2:
        raise ValueError("unknown NIP-44 version")
    nonce, ct, mac = raw[1:33], raw[33:-32], raw[-32:]
    keys = _hkdf_expand(ckey, nonce, 76)
    if not hmac.compare_digest(hmac.new(keys[44:], nonce + ct, hashlib.sha256).digest(), mac):
        raise ValueError("bad MAC")
    pt = _chacha20(keys[:32], keys[32:44], ct)
    n = int.from_bytes(pt[:2], "big")
    return pt[2:2 + n].decode()
