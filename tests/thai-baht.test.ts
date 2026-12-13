import { test } from "node:test";
import assert from "node:assert/strict";
import { thaiBahtText } from "../src/thai-baht.ts";

test("amounts are written out in Thai", () => {
  assert.equal(thaiBahtText(1), "หนึ่งบาทถ้วน");
  assert.equal(thaiBahtText(11), "สิบเอ็ดบาทถ้วน");
  assert.equal(thaiBahtText(21), "ยี่สิบเอ็ดบาทถ้วน");
  assert.equal(thaiBahtText(100), "หนึ่งร้อยบาทถ้วน");
  assert.equal(thaiBahtText(1250.5), "หนึ่งพันสองร้อยห้าสิบบาทห้าสิบสตางค์");
  assert.equal(thaiBahtText(1000000), "หนึ่งล้านบาทถ้วน");
  assert.equal(thaiBahtText(2500000.25), "สองล้านห้าแสนบาทยี่สิบห้าสตางค์");
});
