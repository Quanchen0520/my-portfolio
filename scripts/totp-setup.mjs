// 產生後台用的 TOTP 金鑰與隱藏路徑。
// 用法：node scripts/totp-setup.mjs
// 產生的值只會印在你的終端機，不會寫進任何檔案。

import { randomBytes } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Encode(buf) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += ALPHABET[(value >>> bits) & 31];
      value &= (1 << bits) - 1;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

const secret = base32Encode(randomBytes(20));
const adminPath = `studio-${randomBytes(6).toString("hex")}`;
const label = encodeURIComponent("Portfolio Admin");
const uri = `otpauth://totp/${label}?secret=${secret}&issuer=${label}&algorithm=SHA1&digits=6&period=30`;

console.log(`
1) 在 Google Authenticator / 1Password 等 App 選「輸入設定金鑰」，填入：

   ${secret.match(/.{1,4}/g).join(" ")}

   （類型選「以時間為準」；或把下面的 otpauth 連結轉成 QR code 掃描）
   ${uri}

2) 把下面兩行加到 .env.local，並在 Vercel 專案的 Environment Variables 設定相同的值：

   ADMIN_TOTP_SECRET=${secret}
   ADMIN_PATH=${adminPath}

3) 重新部署後，後台網址為： https://<你的網域>/${adminPath}
`);
