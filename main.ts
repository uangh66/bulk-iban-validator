import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";

// Bulk IBAN checksum validator: one pass over the raw bytes.
// Spaces are skipped, a-z is upper-cased as it comes, and the mod-97
// remainder of the rearranged IBAN is carried digit by digit.
// The first four characters move to the end, so their contribution is
// added at the end of the line: suffix remainder times 10^6 (the four
// characters expand to six digits: two letters, then two digits),
// plus the first four characters' own value, all mod 97.
// 10^6 mod 97 is 27.
function validate(buf) {
  const n = buf.length;
  // Answers go into a byte buffer grown as needed: an answer is at
  // most 11 bytes, and empty input lines make the output longer than
  // the input, so a fixed multiple of the input size will not do.
  let cap = n > 1024 ? n : 1024;
  let out = Buffer.allocUnsafe(cap);
  let o = 0;
  let i = 0;

  while (i < n) {
    let len = 0; // non-space characters on this line
    let c0 = 88; // first letter, upper-cased; X until one is seen
    let c1 = 88; // second letter, upper-cased
    let ccKnown = false; // the first two characters are both letters
    let decided = false; // invalid whatever the rest of the line holds
    let checkDigits = 0;
    let rem = 0; // the suffix number, reduced mod 97 now and then

    while (i < n) {
      const b = buf[i++];
      if (b === 10) break;
      if (b === 32) continue;
      if (decided) continue;
      // Upper-case a-z; every other byte stays as it is, so bytes of
      // a multi-byte UTF-8 character are never letters or digits.
      const u = b >= 97 && b <= 122 ? b - 32 : b;
      if (len === 0) {
        if (u >= 65 && u <= 90) c0 = u;
        else decided = true; // XX INVALID whatever follows
      } else if (len === 1) {
        if (u >= 65 && u <= 90) {
          c1 = u;
          ccKnown = true;
        } else {
          c0 = 88;
          decided = true;
        }
      } else if (len === 2 || len === 3) {
        if (u >= 48 && u <= 57) checkDigits = checkDigits * 10 + (u - 48);
        else decided = true;
      } else if (len === 34) {
        decided = true; // a 35th character: too long whatever it is
      } else if (u >= 48 && u <= 57) {
        if (rem >= 10000000000000) rem %= 97;
        rem = rem * 10 + (u - 48);
      } else if (u >= 65 && u <= 90) {
        if (rem >= 10000000000000) rem %= 97;
        rem = rem * 100 + (u - 55);
      } else {
        decided = true;
      }
      len++;
    }

    let valid = false;
    if (!ccKnown) {
      // Fewer than two leading letters (a lone letter included).
      c0 = 88;
      c1 = 88;
    } else if (!decided && len >= 15) {
      const first4 = (c0 - 55) * 10000 + (c1 - 55) * 100 + checkDigits;
      valid = ((rem % 97) * 27 + first4) % 97 === 1;
    }
    if (o + 11 > cap) {
      const bigger = Buffer.allocUnsafe(cap * 2);
      out.copy(bigger, 0, 0, o);
      out = bigger;
      cap *= 2;
    }
    out[o++] = c0;
    out[o++] = c1;
    out[o++] = 32;
    if (valid) {
      out[o++] = 86; // V
      out[o++] = 65; // A
      out[o++] = 76; // L
      out[o++] = 73; // I
      out[o++] = 68; // D
    } else {
      out[o++] = 73; // I
      out[o++] = 78; // N
      out[o++] = 86; // V
      out[o++] = 65; // A
      out[o++] = 76; // L
      out[o++] = 73; // I
      out[o++] = 68; // D
    }
    out[o++] = 10;
  }
  return out.subarray(0, o);
}

const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
let inputName = null;
try {
  for (const name of readdirSync(inputDir)) {
    if (name.endsWith(".in")) {
      inputName = name;
      break;
    }
  }
} catch {
  inputName = null;
}

if (inputName !== null) {
  const result = validate(readFileSync(inputDir + "/" + inputName));
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(outputDir + "/" + inputName.slice(0, -3) + ".out", result);
} else {
  // Fallback for the brief's sample check: stdin in, stdout out.
  process.stdout.write(validate(readFileSync(0)));
}
