import { expect, test } from "bun:test";
import { compactLocalDate, formatLocalDateTime } from "./local-time.js";

test("times read as Chinese dates in the matter time zone, never as a UTC string", () => {
  expect(formatLocalDateTime("2026-12-09T18:16:02.395Z")).toBe("2026年12月10日 02:16（北京时间）");
  expect(formatLocalDateTime("2026-12-09T18:16:02.395Z", "Europe/Berlin")).toBe("2026年12月9日 19:16（Europe/Berlin）");
  expect(formatLocalDateTime("2026-12-09T18:16:02.395Z", "Not/AZone")).toContain("北京时间");
  expect(compactLocalDate("2026-12-09T18:16:02.395Z")).toBe("20261210");
});
