// src/next-version.ts
import { readFileSync } from "node:fs";

// src/version.ts
function datePrefix(now) {
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const day = String(now.getUTCDate()).padStart(2, "0");
  return `${String(now.getUTCFullYear())}.${month}.${day}`;
}
function nextVersion(tags2, now) {
  const prefix = `${datePrefix(now)}.`;
  const todays = tags2.filter((tag) => tag.startsWith(prefix)).length;
  return `${prefix}${String(todays + 1)}`;
}

// src/next-version.ts
var tags = readFileSync(0, "utf8").split("\n").map((line) => line.trim()).filter(Boolean);
process.stdout.write(`${nextVersion(tags, /* @__PURE__ */ new Date())}
`);
