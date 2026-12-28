import { expect, test } from "vitest";
import { originAllowed, readPayload } from "@/lib/tracking";

const from = (origin?: string) =>
  new Request("https://onlinecount.test/", { headers: origin ? { origin } : {} });

test.each([
  ["https://example.com", "example.com", true],
  ["https://shop.example.com", "example.com", true],
  ["https://example.com:8080", "example.com", true],
  ["https://example.com", "www.example.com", true],
  ["https://example.com", "Example.COM", true],
  ["https://notexample.com", "example.com", false],
  ["https://example.com.evil.com", "example.com", false],
  ["null", "example.com", false],
  [undefined, "example.com", false],
  ["https://anything.com", null, true],
  [undefined, null, true],
])("origin %s on a site limited to %s: %s", (origin, domain, allowed) => {
  expect(originAllowed(from(origin), domain)).toBe(allowed);
});

const key = "a".repeat(32);
const read = (body: string) =>
  readPayload(new Request("https://onlinecount.test/", { method: "POST", body }));

test("a valid payload is read", async () => {
  expect(await read(JSON.stringify({ k: key, v: "visitor-1", n: true })))
    .toEqual({ k: key, v: "visitor-1", n: true });
});
test("only a real true counts as a new visit", async () => {
  expect((await read(JSON.stringify({ k: key, v: "visitor-1", n: "true" })))?.n).toBe(false);
});
test.each([
  ["a bad site key", { k: "ABC", v: "visitor-1" }],
  ["a missing visitor", { k: key }],
  ["a visitor id with other characters", { k: key, v: "visitor 1<b>" }],
  ["an oversized body", { k: key, v: "visitor-1", x: "x".repeat(1100) }],
])("%s is refused", async (_name, body) => {
  expect(await read(JSON.stringify(body))).toBeNull();
});
