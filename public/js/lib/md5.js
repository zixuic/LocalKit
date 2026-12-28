// Pure JavaScript incremental MD5 (RFC 1321) for client-side checksum hashing.
const S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
]
const K = new Uint32Array(64)
for (let i = 0; i < 64; i++) {
  K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0
}

function rotl(x, n) {
  return ((x << n) | (x >>> (32 - n))) >>> 0
}

export class Md5 {
  constructor() {
    this.h = new Uint32Array([0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476])
    this.buf = new Uint8Array(64)
    this.bufLen = 0
    this.totalBytes = 0
  }

  _block(chunk, offset) {
    const m = new Uint32Array(16)
    for (let i = 0; i < 16; i++) {
      const j = offset + i * 4
      m[i] =
        chunk[j] |
        (chunk[j + 1] << 8) |
        (chunk[j + 2] << 16) |
        (chunk[j + 3] << 24)
    }

    let a = this.h[0]
    let b = this.h[1]
    let c = this.h[2]
    let d = this.h[3]

    for (let i = 0; i < 64; i++) {
      let f, g
      if (i < 16) {
        f = (b & c) | (~b & d)
        g = i
      } else if (i < 32) {
        f = (d & b) | (~d & c)
        g = (5 * i + 1) % 16
      } else if (i < 48) {
        f = b ^ c ^ d
        g = (3 * i + 5) % 16
      } else {
        f = c ^ (b | ~d)
        g = (7 * i) % 16
      }
      const temp = d
      d = c
      c = b
      const sum = (a + f + K[i] + m[g]) >>> 0
      b = (b + rotl(sum, S[i])) >>> 0
      a = temp
    }

    this.h[0] = (this.h[0] + a) >>> 0
    this.h[1] = (this.h[1] + b) >>> 0
    this.h[2] = (this.h[2] + c) >>> 0
    this.h[3] = (this.h[3] + d) >>> 0
  }

  update(bytes) {
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
    this.totalBytes += data.length
    let pos = 0

    if (this.bufLen > 0) {
      const take = Math.min(64 - this.bufLen, data.length)
      this.buf.set(data.subarray(0, take), this.bufLen)
      this.bufLen += take
      pos += take
      if (this.bufLen === 64) {
        this._block(this.buf, 0)
        this.bufLen = 0
      }
    }

    while (pos + 64 <= data.length) {
      this._block(data, pos)
      pos += 64
    }

    if (pos < data.length) {
      this.buf.set(data.subarray(pos), 0)
      this.bufLen = data.length - pos
    }
    return this
  }

  digest() {
    const bitLen = BigInt(this.totalBytes) * 8n
    const padLen = ((56 - ((this.bufLen + 1) % 64)) + 64) % 64
    const tail = new Uint8Array(1 + padLen + 8)
    tail[0] = 0x80
    for (let i = 0; i < 8; i++) {
      tail[1 + padLen + i] = Number((bitLen >> BigInt(i * 8)) & 0xffn)
    }
    this.update(tail)

    let hex = ''
    for (let i = 0; i < 4; i++) {
      const v = this.h[i]
      for (let b = 0; b < 4; b++) {
        hex += ((v >>> (b * 8)) & 0xff).toString(16).padStart(2, '0')
      }
    }
    return hex
  }
}

export function md5Hex(bytes) {
  return new Md5().update(bytes).digest()
}
