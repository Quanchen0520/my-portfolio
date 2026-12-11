import { createHmac, timingSafeEqual } from "node:crypto";

// RFC 6238 TOTP（SHA-1、30 秒一組、6 位數），與 Google Authenticator 等 App 相容

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;
const DIGITS = 6;

function base32Decode(input: string): Buffer {
  const clean = input.replace(/\s+/g, "").replace(/=+$/, "").toUpperCase();
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;

  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error("TOTP 金鑰不是有效的 base32");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((value >>> bits) & 0xff);
      value &= (1 << bits) - 1;
    }
  }

  return Buffer.from(bytes);
}

function hotp(key: Buffer, counter: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    (hmac[offset + 1] << 16) |
    (hmac[offset + 2] << 8) |
    hmac[offset + 3];
  return String(code % 10 ** DIGITS).padStart(DIGITS, "0");
}

/**
 * 驗證 6 位數驗證碼；容許前後各一個時間區間（±30 秒）的時鐘誤差。
 */
export function verifyTotp(secret: string, token: string, nowMs = Date.now()): boolean {
  if (!/^\d{6}$/.test(token)) return false;

  const key = base32Decode(secret);
  const counter = Math.floor(nowMs / 1000 / STEP_SECONDS);
  const input = Buffer.from(token);
  let matched = false;

  for (let drift = -1; drift <= 1; drift++) {
    const expected = Buffer.from(hotp(key, counter + drift));
    // 全部比對完才回傳，避免由回應時間推測結果
    if (timingSafeEqual(input, expected)) matched = true;
  }

  return matched;
}
