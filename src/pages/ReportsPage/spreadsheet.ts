import Papa from "papaparse";

const limit = 512 * 1024;
export const header = ["Date", "Type", "Description", "Amount", "Source", "Category", "Payment"];
export class ImportError extends Error {}

function requireValid(ok: unknown, message = "Invalid workbook. Use a single plain worksheet."): asserts ok {
  if (!ok) throw new ImportError(message);
}

function elements(node: Document | Element, tag: string) {
  return Array.from(node.getElementsByTagNameNS("*", tag));
}

function xml(text: string) {
  requireValid(!/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text), "Unsafe XML in workbook.");
  requireValid(text.split("<", 16001).length < 16001, "Worksheet is too complex.");
  const doc = new DOMParser().parseFromString(text, "application/xml");
  requireValid(!elements(doc, "parsererror").length);
  return doc;
}

async function workbook(bytes: Uint8Array) {
  const { ZipReader, Uint8ArrayReader } = await import("@zip.js/zip.js/index-native.js");
  const zip = new ZipReader(new Uint8ArrayReader(bytes), { useWebWorkers: false });
  const files = new Map<string, string>();
  const names = new Set<string>();
  let remaining = 4 * 1024 * 1024;
  try {
    for await (const entry of zip.getEntriesGenerator()) {
      const name = entry.filename;
      requireValid(names.size < 64 && !names.has(name) && !entry.encrypted &&
        !/(^\/|\.\.|\\|:|vba|externalLinks|embeddings|activeX|macrosheet|\.bin$)/i.test(name),
        "Encrypted files, macros, external links and embedded files are unsupported.");
      names.add(name);
      if (entry.directory) continue;
      requireValid(entry.uncompressedSize <= remaining, "Workbook expands beyond 4 MiB.");
      remaining -= entry.uncompressedSize;
      if (!["[Content_Types].xml", "xl/workbook.xml", "xl/sharedStrings.xml", "xl/worksheets/sheet1.xml"].includes(name)
        && !name.endsWith(".rels")) continue;
      const decoder = new TextDecoder("utf-8", { fatal: true });
      let text = "";
      let size = 0;
      await entry.getData(new WritableStream<Uint8Array>({
        write(chunk) {
          size += chunk.length;
          requireValid(size <= entry.uncompressedSize && size <= 1024 * 1024, "Workbook part is too large.");
          text += decoder.decode(chunk, { stream: true });
        },
      }), { checkSignature: true });
      text += decoder.decode();
      requireValid(size === entry.uncompressedSize);
      if (name.endsWith(".rels")) {
        requireValid(!elements(xml(text), "Relationship").some(r => r.getAttribute("TargetMode")?.toLowerCase() === "external"),
          "Remove external links before importing.");
      } else files.set(name, text);
    }
  } finally {
    await zip.close();
  }
  const types = files.get("[Content_Types].xml") ?? "";
  requireValid(types.includes("spreadsheetml.sheet.main+xml") && !/macroEnabled/i.test(types));
  const book = xml(files.get("xl/workbook.xml") ?? "");
  const sheets = elements(book, "sheet");
  requireValid(sheets.length === 1 && (sheets[0].getAttribute("state") ?? "visible") === "visible");
  const legacy = elements(book, "workbookPr")[0]?.getAttribute("date1904");
  const epoch = legacy === "1" || legacy === "true" ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const strings = files.get("xl/sharedStrings.xml");
  const shared = strings ? elements(xml(strings), "si").map(s => s.textContent ?? "") : [];
  const sheet = xml(files.get("xl/worksheets/sheet1.xml") ?? "");
  requireValid(!elements(sheet, "f").length, "Remove formulas and paste values only.");
  const rows = elements(sheet, "row");
  requireValid(rows.length <= 101, "Import up to 100 transactions at a time.");
  return rows.map((row, index) => {
    requireValid(!["1", "true"].includes(row.getAttribute("hidden") ?? ""), "Remove hidden rows.");
    const values = Array<string>(header.length).fill("");
    const seen = new Set<number>();
    for (const cell of elements(row, "c")) {
      const ref = /^([A-G])(\d+)$/.exec(cell.getAttribute("r") ?? "");
      requireValid(ref && Number(ref[2]) === index + 1, "Use columns A–G without blank rows.");
      const column = ref[1].charCodeAt(0) - 65;
      requireValid(!seen.has(column));
      seen.add(column);
      const type = cell.getAttribute("t") ?? "n";
      let value = elements(cell, "v")[0]?.textContent ?? "";
      if (type === "inlineStr") value = elements(cell, "is")[0]?.textContent ?? "";
      else if (type === "s") {
        requireValid(/^\d+$/.test(value) && shared[Number(value)] !== undefined);
        value = shared[Number(value)];
      } else {
        requireValid(["n", "str", "d"].includes(type), "Use plain text, dates and numbers only.");
        if (column === 0 && type === "n" && /^\d{1,6}$/.test(value)) {
          value = new Date(epoch + Number(value) * 86400000).toISOString().slice(0, 10);
        }
      }
      values[column] = value;
    }
    return values;
  });
}

export async function readSpreadsheet(file: File) {
  requireValid(file.size > 0 && file.size <= limit, "Choose a nonempty file up to 512 KiB.");
  requireValid(/\.(csv|xlsx)$/i.test(file.name), "Choose a CSV or XLSX file.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let rows: string[][];
  if (/\.xlsx$/i.test(file.name)) {
    requireValid(bytes[0] === 80 && bytes[1] === 75 && bytes[2] === 3 && bytes[3] === 4);
    rows = await workbook(bytes);
  } else {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    requireValid(!text.includes("\0") && text.split(",", 5001).length < 5001, "Invalid or overly complex CSV.");
    const result = Papa.parse<string[]>(text, { delimiter: ",", skipEmptyLines: true, preview: 102 });
    requireValid(!result.errors.length, "Check the commas and quotation marks in the CSV.");
    rows = result.data;
  }
  requireValid(rows.length >= 2 && rows.length <= 101, "Include a header and 1–100 transactions.");
  requireValid(rows[0].length === header.length && header.every((h, i) => h.toLowerCase() === rows[0][i].trim().toLowerCase()),
    "Use the seven column headings in the template, in order.");
  return rows.slice(1);
}
