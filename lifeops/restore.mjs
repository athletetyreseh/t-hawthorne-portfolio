import { readFileSync } from "node:fs";
import { join } from "node:path";
const read = (name) =>
  JSON.parse(readFileSync(join(process.argv[2], name), "utf8"));
const counts = read("manifest");
const value = (x) =>
  x === null
    ? "NULL"
    : typeof x === "number"
      ? String(x)
      : "'" + String(x).replaceAll("'", "''") + "'";
console.log(
  "CREATE TEMP TABLE recovery_guard(x INTEGER CHECK(x=0)); INSERT INTO recovery_guard SELECT count(*) FROM items WHERE updated>0; DELETE FROM events; DELETE FROM items;",
);
for (const table of ["items", "events", "alerts", "deliveries", "audit"]) {
  if (!Number.isSafeInteger(counts[table])) throw Error("Invalid manifest");
  if (table === "events") console.log("DELETE FROM events;");
  let total = 0;
  for (let i = 0; i < counts[table]; i += 100) {
    for (const r of read(table + "/" + i)) {
      if (Object.keys(r).some((k) => !/^\w+$/.test(k)))
        throw Error("Unexpected column");
      console.log(
        "INSERT INTO " +
          table +
          " (" +
          Object.keys(r).join(",") +
          ") VALUES (" +
          Object.values(r).map(value).join(",") +
          ");",
      );
      total++;
    }
  }
  if (total !== counts[table]) throw Error("Incomplete snapshot");
}
