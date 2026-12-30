/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SchoolProfile } from "../types";
import { formatIndonesianDate } from "./dateUtils";

export interface WordColumn {
  label: string;
  align?: "left" | "center" | "right";
  width?: string;
  isHeaderSmall?: boolean;
}

export interface WordSummaryItem {
  label: string;
  value: string | number;
}

export interface WordReportOptions {
  profile: SchoolProfile;
  title: string;
  subtitle?: string;
  filename: string; // without .doc extension
  orientation?: "portrait" | "landscape";
  columns: WordColumn[];
  rows: Array<Array<string | number>>;
  cellAlignments?: Array<"left" | "center" | "right">;
  cellStyle?: (rowIdx: number, colIdx: number, value: string | number) => string;
  summary?: WordSummaryItem[];
  compact?: boolean;
  footnote?: string;
}

function escapeHtml(raw: string | number | undefined | null): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getTodayDateStr(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

async function urlToDataUrl(url?: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith("data:image/")) return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("read failed"));
      reader.readAsDataURL(blob);
    });
    return dataUrl.startsWith("data:image/") ? dataUrl : null;
  } catch {
    return null;
  }
}

/**
 * Generates and downloads a formatted Microsoft Word (.doc) document with an
 * official Indonesian school letterhead (Kop Surat), bordered report table,
 * optional summary strip, and Principal signature block (Tanda Tangan Kepala Sekolah).
 */
export async function exportReportToWord(options: WordReportOptions): Promise<void> {
  const {
    profile,
    title,
    subtitle,
    filename,
    orientation = "portrait",
    columns,
    rows,
    cellAlignments,
    cellStyle,
    summary,
    compact = false,
    footnote,
  } = options;

  const isLandscape = orientation === "landscape";
  const pageSize = isLandscape ? "29.7cm 21cm" : "21cm 29.7cm";
  const pageMargin = isLandscape ? "1.1cm 1.1cm 1.2cm 1.1cm" : "1.5cm 1.6cm 1.6cm 1.6cm";
  const [leftLogoDataUrl, rightLogoDataUrl] = await Promise.all([
    urlToDataUrl("/logo-jabar.png"),
    profile.logo && profile.logo.startsWith("data:image/")
      ? Promise.resolve(profile.logo)
      : urlToDataUrl("/logo-sekolah-kop.png"),
  ]);
  const printDateLabel = formatIndonesianDate(getTodayDateStr()).replace(/^[^,]+,\s*/, "");
  const schoolNameUpper = escapeHtml(profile.namaSekolah.toUpperCase());
  const headmasterName = escapeHtml(profile.namaKepalaSekolah || "Kepala Sekolah");
  const rawNip = (profile.nipKepalaSekolah || "").trim().replace(/^NIP\.?\s*/i, "");
  const nipText = rawNip
    ? `NIP. ${escapeHtml(rawNip)}`
    : "NIP. ................................................";
  const npsn = escapeHtml(profile.npsn || "-");
  const status = escapeHtml(profile.status || "Negeri");
  const semester = escapeHtml(profile.semester || "-");
  const tahunPelajaran = escapeHtml(profile.tahunPelajaran || "-");

  const headerFontSize = compact ? "6.5pt" : "8.5pt";
  const bodyFontSize = compact ? "6.5pt" : "8.5pt";
  const cellPadding = compact ? "2.5pt 2pt" : "4pt 5pt";

  const leftLogoHtml = leftLogoDataUrl
    ? `<img src="${leftLogoDataUrl}" width="66" height="72" style="width:66px;height:72px;object-fit:contain;" alt="Logo Jawa Barat" />`
    : `&nbsp;`;

  const rightLogoHtml = rightLogoDataUrl
    ? `<img src="${rightLogoDataUrl}" width="68" height="68" style="width:68px;height:68px;object-fit:contain;" alt="Logo Sekolah" />`
    : `&nbsp;`;

  const summaryHtml =
    summary && summary.length > 0
      ? `<table style="width:100%;border-collapse:collapse;margin:8pt 0 10pt 0;">
          <tr>
            ${summary
              .map(
                (item) => `<td style="border:0.75pt solid #cbd5e1;background:#f8fafc;padding:4pt 6pt;text-align:center;">
                  <div style="font-size:7pt;color:#475569;text-transform:uppercase;font-weight:bold;">${escapeHtml(item.label)}</div>
                  <div style="font-size:10pt;color:#0f172a;font-weight:bold;margin-top:1pt;">${escapeHtml(item.value)}</div>
                </td>`
              )
              .join("")}
          </tr>
        </table>`
      : "";

  const theadHtml = `<tr>${columns
    .map((col) => {
      const widthStyle = col.width ? `width:${col.width};` : "";
      const align = col.align || "center";
      const fSize = col.isHeaderSmall ? "6pt" : headerFontSize;
      return `<th style="border:0.75pt solid #334155;background:#e2e8f0;color:#0f172a;font-size:${fSize};font-weight:bold;padding:${cellPadding};text-align:${align};vertical-align:middle;${widthStyle}">${escapeHtml(col.label)}</th>`;
    })
    .join("")}</tr>`;

  const tbodyHtml =
    rows.length === 0
      ? `<tr><td colspan="${columns.length}" style="border:0.75pt solid #64748b;padding:14pt;text-align:center;font-size:9pt;color:#64748b;font-style:italic;">Tidak ada data untuk ditampilkan pada laporan ini.</td></tr>`
      : rows
          .map((row, rowIdx) => {
            const bgDefault = rowIdx % 2 === 1 ? "#f8fafc" : "#ffffff";
            const tds = row
              .map((val, colIdx) => {
                const align = cellAlignments?.[colIdx] ?? columns[colIdx]?.align ?? "left";
                const customStyle = cellStyle ? cellStyle(rowIdx, colIdx, val) : "";
                return `<td style="border:0.75pt solid #64748b;background:${bgDefault};padding:${cellPadding};font-size:${bodyFontSize};text-align:${align};vertical-align:middle;${customStyle}">${escapeHtml(val)}</td>`;
              })
              .join("");
            return `<tr>${tds}</tr>`;
          })
          .join("");

  const footnoteHtml = footnote
    ? `<p style="font-size:7.5pt;color:#475569;margin:6pt 0 0 0;font-style:italic;">${escapeHtml(footnote)}</p>`
    : "";

  const docHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:w="urn:schemas-microsoft-com:office:word"
xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<!--[if gte mso 9]>
<xml>
  <w:WordDocument>
    <w:View>Print</w:View>
    <w:Zoom>100</w:Zoom>
    <w:DoNotOptimizeForBrowser/>
  </w:WordDocument>
</xml>
<![endif]-->
<style>
  @page WordSection1 {
    size: ${pageSize};
    margin: ${pageMargin};
    mso-page-orientation: ${orientation};
  }
  div.WordSection1 {
    page: WordSection1;
  }
  body {
    font-family: "Times New Roman", Times, serif;
    color: #000000;
    margin: 0;
    padding: 0;
  }
  table {
    border-collapse: collapse;
    mso-table-lspace: 0pt;
    mso-table-rspace: 0pt;
  }
  thead {
    display: table-header-group;
  }
  tr {
    page-break-inside: avoid;
  }
</style>
</head>
<body>
<div class="WordSection1">

  <!-- KOP SURAT RESMI SEKOLAH -->
  <table style="width:100%;border-collapse:collapse;border:none;margin-bottom:4pt;">
    <tr>
      <td style="width:82px;border:none;text-align:center;vertical-align:middle;padding:0 6pt 0 0;">
        ${leftLogoHtml}
      </td>
      <td style="border:none;text-align:center;vertical-align:middle;padding:0 4pt;">
        <div style="font-size:11pt;font-weight:bold;letter-spacing:0.3pt;line-height:1.25;">PEMERINTAH DAERAH PROVINSI JAWA BARAT</div>
        <div style="font-size:12pt;font-weight:bold;letter-spacing:0.4pt;line-height:1.25;">DINAS PENDIDIKAN</div>
        <div style="font-size:9.5pt;font-weight:bold;line-height:1.25;">CABANG DINAS PENDIDIKAN WILAYAH IV</div>
        <div style="font-size:13pt;font-weight:bold;line-height:1.3;margin-top:1pt;">${schoolNameUpper}</div>
        <div style="font-size:8.5pt;color:#111827;margin-top:2pt;line-height:1.25;">
          NPSN: ${npsn} &nbsp;|&nbsp; Status: ${status} &nbsp;|&nbsp; Tahun Pelajaran ${tahunPelajaran} &nbsp;|&nbsp; Semester ${semester}
        </div>
      </td>
      <td style="width:82px;border:none;text-align:center;vertical-align:middle;padding:0 0 0 6pt;">
        ${rightLogoHtml}
      </td>
    </tr>
  </table>
  <div style="border-top:2.5pt solid #000000;border-bottom:1pt solid #000000;height:2pt;margin:2pt 0 12pt 0;"></div>

  <!-- JUDUL LAPORAN -->
  <div style="text-align:center;margin-bottom:10pt;">
    <div style="font-size:12pt;font-weight:bold;text-transform:uppercase;text-decoration:underline;letter-spacing:0.3pt;">
      ${escapeHtml(title)}
    </div>
    ${subtitle ? `<div style="font-size:9.5pt;color:#1e293b;margin-top:3pt;">${escapeHtml(subtitle)}</div>` : ""}
  </div>

  ${summaryHtml}

  <!-- TABEL DATA -->
  <table style="width:100%;border-collapse:collapse;font-family:Arial,Helvetica,sans-serif;">
    <thead>
      ${theadHtml}
    </thead>
    <tbody>
      ${tbodyHtml}
    </tbody>
  </table>

  ${footnoteHtml}

  <!-- TANDA TANGAN KEPALA SEKOLAH -->
  <div style="margin-top:22pt;page-break-inside:avoid;">
    <table style="width:100%;border-collapse:collapse;border:none;">
      <tr>
        <td style="width:60%;border:none;">&nbsp;</td>
        <td style="width:40%;border:none;text-align:left;vertical-align:top;font-size:10pt;line-height:1.45;">
          <div>Karawang, ${escapeHtml(printDateLabel)}</div>
          <div>Mengetahui,</div>
          <div>Kepala ${escapeHtml(profile.namaSekolah)},</div>
          <div style="height:56pt;">&nbsp;</div>
          <div style="font-weight:bold;text-decoration:underline;">${headmasterName}</div>
          <div style="font-size:9.5pt;color:#1e293b;">${nipText}</div>
        </td>
      </tr>
    </table>
  </div>

</div>
</body>
</html>`;

  const blob = new Blob(["\ufeff", docHtml], {
    type: "application/msword;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".doc") ? filename : `${filename}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
