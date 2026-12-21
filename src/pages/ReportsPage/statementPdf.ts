import wordmarkFont from "@expo-google-fonts/space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf?inline";
import { jsPDF } from "jspdf";
import { autoTable, type Cell, type CellHook } from "jspdf-autotable";
import { statementTable } from "./statementTable";
import { money, type StatementRow } from "./statement";
import type { Filters } from "./ReportFilters";

const ink = "#142E2B";
const muted = "#49635F";
const green = "#086749";
const red = "#9B3F30";

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const formatDate = (value: string) => dateFormat.format(new Date(value));
const clean = (text: string) => text.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, " ");

// Standard PDF fonts only cover Western text. Shape other scripts with the browser's fonts.
function shapedText(value: string, width: number) {
  const canvas = document.createElement("canvas");
  const scale = 3;
  const context = canvas.getContext("2d")!;
  const font = "26px sans-serif";
  context.font = font;
  const lines = [""];
  const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  for (const { segment } of segments.segment(value)) {
    if (segment === "\n") {
      lines.push("");
      continue;
    }
    const i = lines.length - 1;
    if (lines[i] && context.measureText(lines[i] + segment).width > width * scale) lines.push(segment);
    else lines[i] += segment;
  }
  canvas.width = width * scale;
  canvas.height = lines.length * 39;
  context.font = font;
  context.fillStyle = ink;
  lines.forEach((line, i) => context.fillText(line, 0, 28 + i * 39));
  return canvas;
}

export async function statementPdf(rows: StatementRow[], filters: Filters, generated: Date) {
  const { body, summary, balance } = statementTable(rows);
  const start = formatDate(filters.from ?? rows[0].date);
  const end = formatDate(filters.to ?? rows[rows.length - 1].date);
  const period = start === end ? start : start + "  –  " + end;
  return renderPdf({
    title: "Transaction Statement", subtitle: period, generated,
    widths: [83, 143, 126, 126, 89, 99, 108],
    headings: ["Date", "Description", "Category", "Source · Payment", "Debit", "Credit", "Balance"],
    metrics: [
      { label: "Income", icon: "in", background: "#E0EFE6", stroke: "#336C49", value: money(summary.INCOME), color: "#336C49" },
      { label: "Expense", icon: "out", background: "#F4E3DF", stroke: "#9C382B", value: money(summary.EXPENSE), color: "#9C382B" },
      { label: "Net balance", icon: "wallet", background: "#E2EBF4", stroke: "#305480", value: displayAmount(balance), color: balance < 0n ? red : "#305480" },
      { label: "Transactions", icon: "list", background: "#E5EAE8", stroke: "#1D2925", value: rows.length.toLocaleString("en-IN"), color: ink, count: true },
    ],
    amountColors: [red, green, ink], body,
    tableStyle: {
      rightAlignAmounts: true,
      parse({ cell, section, row, column }) {
        const style = cell.styles;
        if (section === "head") {
          Object.assign(style, { halign: "left", fontSize: 8.5, cellPadding: 6, fillColor: "#1D302A" });
          return;
        }
        const total = row.index === rows.length;
        style.fillColor = "#FFFFFF";
        style.cellPadding = { top: total ? 8 : 5, bottom: 5, left: 7, right: 10 };
        style.fontStyle = total || column.index === 6 ? "bold" : "normal";
        if (total) style.textColor = ink;
        if (column.index === 6 && cell.text[0].endsWith(" Dr")) style.textColor = red;
      },
      draw({ doc, cell, row, column, section }) {
        const { x, y, width, height } = cell;
        if (section === "head") {
          if (column.index) doc.setDrawColor("#53645F").setLineWidth(0.35).line(x, y, x, y + height);
        } else {
          const total = row.index === rows.length;
          doc.setDrawColor(total ? ink : "#DCE4E1").setLineWidth(total ? 1.4 : 0.5).line(x, y, x + width, y);
        }
      },
    },
  });
}

function displayAmount(value: bigint) {
  return value < 0n ? money(-value) + " Dr" : money(value);
}

interface Metric {
  label: string;
  value: string;
  color: string;
  icon: "in" | "out" | "clock" | "wallet" | "list";
  background: string;
  stroke?: string;
  count?: boolean;
}

function drawMetricIcon(doc: jsPDF, { icon, background, color, stroke = color }: Metric, x: number, y: number) {
  doc.saveGraphicsState().setFillColor(background).circle(x, y, 15, "F");
  doc.setDrawColor(stroke).setLineWidth(1.15).setLineCap("round").setLineJoin("round");
  if (icon === "in" || icon === "out") {
    const d = icon === "in" ? 3 : -3;
    doc.line(x - d, y + d, x + d, y - d);
    doc.line(x - d, y - d, x - d, y + d).line(x - d, y + d, x + d, y + d);
  } else if (icon === "clock") {
    doc.circle(x, y, 5.5, "S").line(x, y - 3.4, x, y).line(x, y, x + 2.4, y + 1.6);
  } else if (icon === "wallet") {
    doc.roundedRect(x - 5.5, y - 3, 11, 8, 1, 1, "S");
    doc.line(x - 5.5, y - 2, x - 5.5, y - 5).line(x - 5.5, y - 5, x + 3, y - 5);
    doc.setFillColor(stroke).circle(x + 2.4, y + 1, 0.65, "F");
  } else {
    doc.setFillColor(stroke);
    for (const offset of [-4, 0, 4]) {
      doc.circle(x - 5.5, y + offset, 0.65, "F").line(x - 2, y + offset, x + 5.5, y + offset);
    }
  }
  doc.restoreGraphicsState();
}

interface PdfReport {
  title: string;
  subtitle: string;
  generated: Date;
  metrics: Metric[];
  widths: number[];
  headings: string[];
  body: string[][];
  amountColors: string[];
  tableStyle?: { parse: CellHook; draw: CellHook; rightAlignAmounts: boolean };
}

export async function renderPdf({ title, subtitle, generated, metrics, widths, headings, body, amountColors, tableStyle }: PdfReport) {
  const firstAmount = headings.length - amountColors.length;
  const logo = new Image();
  logo.src = "/oxyvault.svg";
  await logo.decode();
  // Use the decoded local asset once, avoiding another image request per page.
  const badge = document.createElement("canvas");
  badge.width = badge.height = 192;
  const context = badge.getContext("2d")!;
  context.drawImage(logo, 0, 0, 192, 192);
  context.globalCompositeOperation = "source-in";
  context.fillStyle = "#000000";
  context.fillRect(0, 0, 192, 192);
  const logoData = badge.toDataURL("image/png");
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4", compress: true });
  doc.addFileToVFS("SpaceGrotesk-Bold.ttf", wordmarkFont.split(",")[1]);
  doc.addFont("SpaceGrotesk-Bold.ttf", "SpaceGrotesk", "bold");
  doc.setProperties({ title: "OxyVault " + title, author: "OxyVault" });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const left = (width - widths.reduce((sum, w) => sum + w, 0)) / 2;
  const right = width - left;
  const timestamp = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
    second: "2-digit", timeZoneName: "shortOffset",
  }).format(generated);
  // PDF Helvetica lacks ₹. Draw the currency mark separately so the numbers stay selectable.
  const rupee = (x: number, baseline: number, size: number, color: string) => {
    const top = baseline - size * 0.69;
    doc.saveGraphicsState().setDrawColor(color).setLineWidth(size * 0.085);
    doc.line(x, top, x + size * 0.5, top);
    doc.line(x, top + size * 0.17, x + size * 0.5, top + size * 0.17);
    doc.lines([[0.17, 0], [0.29, 0, 0.29, 0.35, 0, 0.35], [-0.13, 0], [0.32, 0.35]],
      x, top, [size, size], "S");
    doc.restoreGraphicsState();
  };
  const bold = (size: number) => doc.setFont("helvetica", "bold").setFontSize(size);
  const brand = (size: number) => doc.setFont("SpaceGrotesk", "bold").setFontSize(size);
  const wordmark = "OxyVault";
  const logoSize = 27;
  const images = new WeakMap<Cell, HTMLCanvasElement>();

  const subtitleImage = /[^ -~–]/u.test(subtitle) ? shapedText(clean(subtitle), 475) : null;
  autoTable(doc, {
    margin: { left, right: left, top: 129, bottom: 47 },
    head: [headings],
    body,
    theme: "plain",
    rowPageBreak: "avoid",
    showHead: "everyPage",
    styles: { fontSize: 8.5, cellPadding: 7, textColor: ink, valign: "middle", overflow: "linebreak" },
    headStyles: { font: "helvetica", halign: "center", fillColor: ink, textColor: "#FFFFFF", fontStyle: "bold", fontSize: 8, cellPadding: 8 },
    alternateRowStyles: { fillColor: "#F1F6F5" },
    columnStyles: Object.fromEntries(widths.map((cellWidth, index) => [index, { cellWidth }])),
    willDrawPage() {
      doc.setFillColor("#FFFFFF").rect(0, 0, width, height, "F");
    },
    didParseCell(data) {
      const { cell, column, section } = data;
      if (section === "head" && column.index >= firstAmount) cell.text = [""];
      if (section === "body" && column.index >= firstAmount) {
        cell.styles.halign = "right";
        if (cell.text[0]) {
          cell.styles.textColor = amountColors[column.index - firstAmount];
          cell.styles.fontStyle = "bold";
          cell.text = [displayAmount(BigInt(cell.text[0]))];
          doc.setFont("helvetica", "bold").setFontSize(8.5);
          const available = widths[column.index] - 18;
          cell.styles.fontSize = Math.min(8.5, 8.5 * available / doc.getTextWidth(cell.text[0]));
        }
      }
      tableStyle?.parse(data);
      if (section === "body" && cell.text.some(line => /[^\n\u0020-\u007e·]/u.test(line))) {
        const image = shapedText(cell.text.join("\n"), widths[column.index] - 14);
        images.set(cell, image);
        cell.styles.minCellHeight = image.height / 3 + 14;
        cell.text = [""];
      }
    },
    didDrawCell(data) {
      const { cell, column, section } = data;
      if (section === "head" && column.index >= firstAmount) {
        const size = cell.styles.fontSize;
        const prefix = headings[column.index] + " (";
        const markWidth = size * 0.65;
        const labelWidth = bold(size).getTextWidth(prefix + ")") + markWidth;
        const start = cell.x + (tableStyle?.rightAlignAmounts ? cell.width - labelWidth - 10 : (cell.width - labelWidth) / 2);
        const baseline = cell.y + cell.height / 2 + size * 0.35;
        const markX = start + doc.getTextWidth(prefix);
        doc.setTextColor("#FFFFFF").text(prefix, start, baseline).text(")", markX + markWidth, baseline);
        rupee(markX + size * 0.075, baseline, size, "#FFFFFF");
      }
      tableStyle?.draw(data);
      const image = images.get(cell);
      if (image) doc.addImage(image, "PNG", cell.x + 7, cell.y + 7, image.width / 3, image.height / 3);
    },
  });
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFillColor(green).rect(0, 0, width, 5, "F");
    doc.addImage(logoData, "PNG", left, 24, logoSize, logoSize, "logo");
    brand(21).setTextColor("#000000").text(wordmark, left + logoSize + 6, 45);
    doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(ink)
      .text(title, right, 33, { align: "right" });
    if (subtitleImage) {
      doc.addImage(subtitleImage, "PNG", right - 475, 38, 475, Math.min(30, subtitleImage.height / 3), "subtitle");
    } else {
      doc.setFont("helvetica", "normal").setFontSize(12).setTextColor(muted);
      doc.setFontSize(Math.min(12, 12 * 475 / Math.max(1, doc.getTextWidth(subtitle))))
        .text(subtitle, right, 51, { align: "right" });
    }

    const gap = 9;
    const cardWidth = (right - left - gap * (metrics.length - 1)) / metrics.length;
    metrics.forEach(({ label, value, color, count }, i) => {
      const x = left + i * (cardWidth + gap);
      doc.setDrawColor("#DCE5E1").setLineWidth(0.75).setFillColor("#FFFFFF")
        .roundedRect(x, 67, cardWidth, 51, 8, 8, "FD");
      drawMetricIcon(doc, metrics[i], x + 25, 92.5);
      const textX = x + 49;
      doc.setFont("helvetica", "normal").setFontSize(9).setTextColor("#56645F").text(label, textX, 87);
      const symbolWidth = count ? 0 : 0.62;
      const size = Math.min(14, (cardWidth - 59) / (bold(14).getTextWidth(value) / 14 + symbolWidth));
      if (!count) rupee(textX, 104, size, color);
      bold(size).setTextColor(color).text(value, textX + size * symbolWidth, 104);
    });

    doc.line(left, height - 37, right, height - 37);
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(muted).text(timestamp, left, height - 21);
    const pagination = "   /   Page " + page + " of " + pages;
    const wordmarkRight = right - bold(8).getTextWidth(pagination);
    doc.setTextColor(ink).text(pagination, right, height - 21, { align: "right" });
    brand(9).text(wordmark, wordmarkRight, height - 21, { align: "right" });
  }
  return doc.output("blob");
}
