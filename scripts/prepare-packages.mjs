// Checks every row of data/packages.csv and prepares the import SQL.
// Run: npm run prepare:packages            (reads data/packages.csv)
//      npm run prepare:packages -- other.csv
//
// Valid rows go into data/packages-import.sql. Claude runs that file through
// the Supabase connection (or paste it into Supabase -> SQL Editor -> Run).
// Invalid rows are left out, with a message that says why.
// Rows whose destination starts with "דוגמה" are examples and are skipped.
// Re-running is safe: a package with the same destination and dates is updated.

import { readFileSync, writeFileSync } from "node:fs";

const inputPath = process.argv[2] ?? "data/packages.csv";
const outputPath = "data/packages-import.sql";

const COLUMNS = [
  "destination",
  "country",
  "depart_date",
  "return_date",
  "flight_price",
  "hotel_price",
  "price_checked_at",
];

// ---------- CSV ----------

/** Splits CSV text into rows of cells. Handles quoted cells ("a, b" and ""). */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

// ---------- Checks ----------

/** Accepts 2027-03-10 or 10/03/2027 (also 10.03.2027). Returns "YYYY-MM-DD" or null. */
function parseDate(value) {
  const v = value.trim();
  let y, m, d;
  let match = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) {
    [, y, m, d] = match.map(Number);
  } else {
    match = v.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/);
    if (!match) return null;
    [, d, m, y] = match.map(Number);
  }
  const date = new Date(Date.UTC(y, m - 1, d));
  // Rejects dates like 31/02/2027 that JavaScript would roll over.
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return null;
  }
  return date.toISOString().slice(0, 10);
}

/** Accepts 650, 650.5, "1,200", 1200 ₪. Returns a number or null. */
function parsePrice(value) {
  const v = value.replace(/[₪,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return null;
  return Number(v);
}

function checkRow(cells) {
  const errors = [];
  const get = (name) => (cells[COLUMNS.indexOf(name)] ?? "").trim();

  const destination = get("destination");
  const country = get("country");
  if (!destination) errors.push("חסר יעד");
  if (!country) errors.push("חסרה מדינה");

  const depart = parseDate(get("depart_date"));
  const ret = parseDate(get("return_date"));
  const checked = parseDate(get("price_checked_at"));
  if (!get("depart_date")) errors.push("חסר תאריך יציאה");
  else if (!depart) errors.push(`תאריך יציאה לא תקין: "${get("depart_date")}"`);
  if (!get("return_date")) errors.push("חסר תאריך חזרה");
  else if (!ret) errors.push(`תאריך חזרה לא תקין: "${get("return_date")}"`);
  if (depart && ret && ret <= depart) errors.push("תאריך החזרה חייב להיות אחרי תאריך היציאה");
  if (!get("price_checked_at")) errors.push("חסר תאריך בדיקת המחיר");
  else if (!checked) errors.push(`תאריך בדיקת המחיר לא תקין: "${get("price_checked_at")}"`);

  const flight = parsePrice(get("flight_price"));
  const hotel = parsePrice(get("hotel_price"));
  if (flight === null || flight <= 0) errors.push(`מחיר טיסה חייב להיות מספר חיובי (קיבלתי "${get("flight_price")}")`);
  if (hotel === null || hotel <= 0) errors.push(`מחיר מלון חייב להיות מספר חיובי (קיבלתי "${get("hotel_price")}")`);

  return {
    errors,
    pkg: { destination, country, depart, ret, flight, hotel, checked },
  };
}

// ---------- Main ----------

let text;
try {
  text = readFileSync(inputPath, "utf8").replace(/^\uFEFF/, "");
} catch {
  console.error(`✗ לא מצאתי את הקובץ ${inputPath}`);
  process.exit(1);
}

const rows = parseCsv(text).filter((r) => r.some((c) => c.trim() !== ""));
if (rows.length === 0) {
  console.error("✗ הקובץ ריק");
  process.exit(1);
}

const header = rows[0].map((h) => h.trim());
const missing = COLUMNS.filter((c) => !header.includes(c));
if (missing.length > 0) {
  console.error(`✗ חסרות עמודות בשורת הכותרות: ${missing.join(", ")}`);
  console.error(`  שורת הכותרות צריכה להיות: ${COLUMNS.join(",")}`);
  process.exit(1);
}
// Reorder cells to COLUMNS order, whatever order the file uses.
const order = COLUMNS.map((c) => header.indexOf(c));

const valid = [];
const seen = new Map();
let skippedExamples = 0;
let invalid = 0;

rows.slice(1).forEach((raw, i) => {
  const line = i + 2; // line number in the file (header is line 1)
  const cells = order.map((idx) => raw[idx] ?? "");
  if (cells[0].trim().startsWith("דוגמה")) {
    skippedExamples++;
    return;
  }
  const { errors, pkg } = checkRow(cells);
  if (errors.length === 0) {
    const key = `${pkg.destination}|${pkg.depart}|${pkg.ret}`;
    if (seen.has(key)) {
      errors.push(`כפילות: אותו יעד ואותם תאריכים כמו בשורה ${seen.get(key)}`);
    } else {
      seen.set(key, line);
    }
  }
  if (errors.length > 0) {
    invalid++;
    console.log(`✗ שורה ${line} (${pkg.destination || "בלי יעד"}) לא תיכנס: ${errors.join("; ")}`);
  } else {
    valid.push(pkg);
  }
});

console.log("");
console.log(`✓ שורות תקינות: ${valid.length}`);
if (invalid > 0) console.log(`✗ שורות שנפסלו: ${invalid}`);
if (skippedExamples > 0) console.log(`- שורות דוגמה שדילגתי עליהן: ${skippedExamples}`);

if (valid.length === 0) {
  console.log("\nאין שורות לייבא, לא נוצר קובץ SQL.");
  process.exit(invalid > 0 ? 1 : 0);
}

const q = (s) => `'${s.replace(/'/g, "''")}'`;
const values = valid
  .map(
    (p) =>
      `  (${q(p.destination)}, ${q(p.country)}, '${p.depart}', '${p.ret}', ${p.flight}, ${p.hotel}, '${p.checked}')`,
  )
  .join(",\n");

const sql = `-- Generated by scripts/prepare-packages.mjs from ${inputPath}. Do not edit by hand.
-- ${valid.length} packages. Same destination and dates -> prices are updated.
insert into public.packages
  (destination, country, depart_date, return_date, flight_price, hotel_price, price_checked_at)
values
${values}
on conflict (destination, depart_date, return_date) do update set
  country = excluded.country,
  flight_price = excluded.flight_price,
  hotel_price = excluded.hotel_price,
  price_checked_at = excluded.price_checked_at;
`;

writeFileSync(outputPath, sql, "utf8");
console.log(`\nהקובץ ${outputPath} מוכן לייבוא.`);
