/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useDeferredValue, useEffect } from "react";
import { Student, AttendanceRecord, SchoolProfile } from "../types";
import { getDatesForMonth, isWeekend, getHolidayLabel, formatShortDayDate, getDayName } from "../utils/dateUtils";
import * as XLSX from "xlsx";
import { exportReportToWord } from "../utils/wordExport";
import { Search, Download, Calendar, Info, CalendarDays, Trash2, ChevronLeft, ChevronRight, FileText } from "lucide-react";

interface RekapTabProps {
  students: Student[];
  records: AttendanceRecord[];
  profile: SchoolProfile;
  onClearAllRecords?: () => void;
}

interface DateMeta {
  dateStr: string;
  dayNum: string;
  dayName: string;
  shortDay: string;
  shortTitle: string;
  isWk: boolean;
  holidayLabel: string | null;
  isFuture: boolean;
}

interface AttendanceMarker {
  text: string;
  type: "WEEKEND" | "HOLIDAY" | "HADIR" | "SAKIT" | "IZIN" | "ALPA" | "TERLAMBAT" | "FUTURE" | "ABSEN";
  tooltip: string;
}

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

const YEARS_LIST = Array.from({ length: 15 }, (_, i) => 2024 + i);

const MARKER_CELL_CLASSES: Record<AttendanceMarker["type"], string> = {
  WEEKEND: "text-center p-0.5 border border-rose-100 font-bold select-none bg-rose-50 text-rose-300 text-[10px]",
  HOLIDAY: "text-center p-0.5 border border-yellow-100 font-bold select-none bg-yellow-50 text-yellow-500 text-[10px]",
  HADIR: "text-center p-0.5 border border-slate-100 font-bold select-none text-emerald-600 bg-emerald-50 text-[11px]",
  TERLAMBAT: "text-center p-0.5 border border-slate-100 font-bold select-none text-amber-600 bg-amber-50 text-[11px]",
  SAKIT: "text-center p-0.5 border border-slate-100 font-bold select-none text-blue-600 bg-blue-50 text-[11px]",
  IZIN: "text-center p-0.5 border border-slate-100 font-bold select-none text-amber-600 bg-amber-50 text-[11px]",
  ALPA: "text-center p-0.5 border border-slate-100 font-bold select-none text-rose-600 bg-rose-50 text-[11px]",
  FUTURE: "text-center p-0.5 border border-slate-100 font-bold select-none text-slate-300 bg-slate-50/40 text-[11px]",
  ABSEN: "text-center p-0.5 border border-slate-100 font-bold select-none text-rose-600 bg-rose-50 text-[11px]",
};

function resolveAttendanceMarker(
  meta: DateMeta,
  studentMap: Map<string, AttendanceRecord> | undefined
): AttendanceMarker {
  if (meta.isWk) {
    return { text: "✕", type: "WEEKEND", tooltip: "Hari Libur Akhir Pekan (Sabtu/Minggu)" };
  }

  if (meta.holidayLabel) {
    return { text: "LBR", type: "HOLIDAY", tooltip: `Hari Libur: ${meta.holidayLabel}` };
  }

  const matchRecord = studentMap ? studentMap.get(meta.dateStr) : undefined;

  if (matchRecord) {
    const ket = matchRecord.keterangan;
    const timePart = matchRecord.waktuAbsensi.split(" ")[1] || "00:00:00";
    if (ket === "H") {
      if (matchRecord.id && (matchRecord.id.startsWith("manual-H") || matchRecord.id.startsWith("manual-"))) {
        // Manual input of "Hadir" in the journal remains "TA" (Tidak Absen) in spreadsheet rekap
      } else {
        return { text: "H", type: "HADIR", tooltip: `Hadir tepat waktu di jam ${timePart}` };
      }
    } else if (ket === "S") {
      return { text: "S", type: "SAKIT", tooltip: "Sakit (Dengan Keterangan)" };
    } else if (ket === "I") {
      return { text: "I", type: "IZIN", tooltip: "Izin (Dengan Keterangan)" };
    } else if (ket === "A") {
      return { text: "A", type: "ALPA", tooltip: "Alpa (Tanpa Keterangan)" };
    } else if (ket === "DT") {
      return { text: "DT", type: "TERLAMBAT", tooltip: `Datang terlambat: +${matchRecord.menitTerlambat} menit (${timePart})` };
    } else if (!matchRecord.id || !matchRecord.id.startsWith("manual-H")) {
      return { text: "H", type: "HADIR", tooltip: "Hadir" };
    }
  }

  if (meta.isFuture) {
    return { text: "", type: "FUTURE", tooltip: "Belum Hari & Tanggal Absensi" };
  }

  return { text: "TA", type: "ABSEN", tooltip: "Tidak hadir / tidak melakukan absensi barcode" };
}

interface RekapRowProps {
  rowNumber: number;
  siswa: Student;
  dateMeta: DateMeta[];
  studentMap: Map<string, AttendanceRecord> | undefined;
}

const RekapRow = React.memo(function RekapRow({
  rowNumber,
  siswa,
  dateMeta,
  studentMap,
}: RekapRowProps) {
  let onTimeCount = 0;
  let lateCount = 0;
  let absentCount = 0;

  const cells = dateMeta.map((meta) => {
    const marker = resolveAttendanceMarker(meta, studentMap);
    if (!meta.isWk && !meta.holidayLabel) {
      if (marker.type === "HADIR") onTimeCount++;
      else if (marker.type === "TERLAMBAT") lateCount++;
      else if (marker.type === "ABSEN" || marker.type === "ALPA") absentCount++;
    }
    return { dateStr: meta.dateStr, marker };
  });

  return (
    <tr className="group hover:bg-slate-50 transition-colors">
      <td className="py-2 px-3 border border-slate-200 text-center font-bold text-slate-400 sticky left-0 bg-white group-hover:bg-slate-50">{rowNumber}</td>
      <td className="py-2 px-3 border border-slate-200 font-bold text-slate-800 sticky left-12 bg-white group-hover:bg-slate-50">{siswa.nis}</td>
      <td className="py-2 px-4 border border-slate-200 font-sans font-bold text-slate-800 sticky left-36 bg-white truncate group-hover:bg-slate-50 whitespace-nowrap">{siswa.nama}</td>
      <td className="py-2 px-3 border border-slate-200 font-sans text-center font-semibold text-slate-500 bg-slate-50/20">{siswa.kelas}</td>

      {cells.map(({ dateStr, marker }) => (
        <td
          key={dateStr}
          className={MARKER_CELL_CLASSES[marker.type]}
          title={`${siswa.nama} (${dateStr}): ${marker.tooltip}`}
        >
          {marker.text}
        </td>
      ))}

      <td className="py-2 px-1 border border-slate-200 bg-emerald-50/50 text-emerald-700 font-bold text-center text-xs">{onTimeCount}</td>
      <td className="py-2 px-1 border border-slate-200 bg-amber-50/50 text-amber-700 font-bold text-center text-xs">{lateCount}</td>
      <td className="py-2 px-1 border border-slate-200 bg-rose-50/50 text-rose-700 font-bold text-center text-xs">{absentCount}</td>
    </tr>
  );
});

export default function RekapTab({
  students,
  records,
  profile,
  onClearAllRecords,
}: RekapTabProps) {
  // Filters states
  const [searchTerm, setSearchTerm] = useState("");
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [classFilter, setClassFilter] = useState("Semua");
  const [sortOrder, setSortOrder] = useState<"A-Z" | "Z-A">("A-Z");
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  // Pagination states (default 30 rows per page for instant rendering)
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(30);

  // Date selection states
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth());

  // Compute today string once per mount (stable YYYY-MM-DD local date)
  const todayStr = useMemo(() => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }, []);

  // Precompute all metadata for the active month ONCE (max 31 calls instead of 45,000+)
  const dateMeta = useMemo<DateMeta[]>(() => {
    const dates = getDatesForMonth(selectedYear, selectedMonth);
    return dates.map((dateStr) => {
      const dayName = getDayName(dateStr);
      return {
        dateStr,
        dayNum: dateStr.split("-")[2],
        dayName,
        shortDay: dayName.substring(0, 3),
        shortTitle: formatShortDayDate(dateStr),
        isWk: isWeekend(dateStr),
        holidayLabel: getHolidayLabel(dateStr, profile.holidayRanges),
        isFuture: dateStr > todayStr,
      };
    });
  }, [selectedYear, selectedMonth, profile.holidayRanges, todayStr]);

  // O(1) double lookup map for attendance records
  const recordMap = useMemo(() => {
    const map = new Map<string, Map<string, AttendanceRecord>>();
    for (let i = 0; i < records.length; i++) {
      const r = records[i];
      const dateKey = r.waktuAbsensi.substring(0, 10);
      let studentDates = map.get(r.nis);
      if (!studentDates) {
        studentDates = new Map<string, AttendanceRecord>();
        map.set(r.nis, studentDates);
      }
      studentDates.set(dateKey, r);
    }
    return map;
  }, [records]);

  // Distinct classes list (memoized)
  const classesList = useMemo(
    () => Array.from(new Set(students.map((s) => s.kelas))).sort(),
    [students]
  );

  // Filtered and sorted students (memoized, deferred search keeps input responsive)
  const filteredStudents = useMemo(() => {
    const q = deferredSearchTerm.trim().toLowerCase();
    const list = students.filter((s) => {
      const matchClass = classFilter === "Semua" || s.kelas === classFilter;
      if (!matchClass) return false;
      if (!q) return true;
      return s.nama.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q);
    });
    return list.sort((a, b) =>
      sortOrder === "A-Z" ? a.nama.localeCompare(b.nama) : b.nama.localeCompare(a.nama)
    );
  }, [students, deferredSearchTerm, classFilter, sortOrder]);

  // Reset to page 1 when filters/month/year/sort/pageSize change
  useEffect(() => {
    setCurrentPage(1);
  }, [deferredSearchTerm, classFilter, sortOrder, selectedMonth, selectedYear, pageSize]);

  // Paginated slice
  const effectivePageSize = pageSize === 0 ? Math.max(filteredStudents.length, 1) : pageSize;
  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * effectivePageSize;
  const endIndex = Math.min(startIndex + effectivePageSize, filteredStudents.length);

  const visibleStudents = useMemo(
    () => filteredStudents.slice(startIndex, endIndex),
    [filteredStudents, startIndex, endIndex]
  );

  // Excel exporter ALWAYS covers ALL filteredStudents (not just current page)
  const handleDownloadSpreadsheet = () => {
    const headers = ["NIS", "Nama Siswa", "Kelas"];
    dateMeta.forEach((meta) => {
      headers.push(`${meta.dayName} (${meta.dayNum})`);
    });
    headers.push("Total Tepat (H)", "Total Telat (DT)", "Total Alpa (TA)");

    const dataRows = filteredStudents.map((siswa) => {
      const studentMap = recordMap.get(siswa.nis);
      const compiledRow: (string | number)[] = [siswa.nis, siswa.nama, siswa.kelas];
      let onTimeCount = 0;
      let lateCount = 0;
      let absentCount = 0;

      for (let i = 0; i < dateMeta.length; i++) {
        const meta = dateMeta[i];
        const marker = resolveAttendanceMarker(meta, studentMap);
        compiledRow.push(marker.text);
        if (!meta.isWk && !meta.holidayLabel) {
          if (marker.type === "HADIR") onTimeCount++;
          else if (marker.type === "TERLAMBAT") lateCount++;
          else if (marker.type === "ABSEN" || marker.type === "ALPA") absentCount++;
        }
      }

      compiledRow.push(onTimeCount, lateCount, absentCount);
      return compiledRow;
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
    XLSX.utils.book_append_sheet(wb, ws, `Rekap Absensi ${MONTH_NAMES[selectedMonth]}`);
    XLSX.writeFile(wb, `Rekap_Absensi_Spreadsheet_${MONTH_NAMES[selectedMonth]}_${selectedYear}.xlsx`);
  };

  const handleDownloadWordSpreadsheet = async () => {
    const classLabel = classFilter === "Semua" ? "Semua Kelas" : `Kelas ${classFilter}`;
    const columns = [
      { label: "No", align: "center" as const, width: "22px" },
      { label: "NIS", align: "center" as const, width: "54px" },
      { label: "Nama Siswa", align: "left" as const, width: "120px" },
      { label: "Kls", align: "center" as const, width: "36px" },
      ...dateMeta.map((meta) => ({
        label: meta.dayNum,
        align: "center" as const,
        width: "16px",
        isHeaderSmall: true,
      })),
      { label: "H", align: "center" as const, width: "22px" },
      { label: "DT", align: "center" as const, width: "22px" },
      { label: "TA", align: "center" as const, width: "22px" },
    ];

    const rows = filteredStudents.map((siswa, idx) => {
      const studentMap = recordMap.get(siswa.nis);
      const compiledRow: Array<string | number> = [idx + 1, siswa.nis, siswa.nama, siswa.kelas];
      let onTimeCount = 0;
      let lateCount = 0;
      let absentCount = 0;

      for (let i = 0; i < dateMeta.length; i++) {
        const meta = dateMeta[i];
        const marker = resolveAttendanceMarker(meta, studentMap);
        let shortCode = marker.text;
        if (meta.isWk) shortCode = "✕";
        else if (meta.holidayLabel) shortCode = "L";
        else if (marker.type === "HADIR") {
          shortCode = "H";
          onTimeCount++;
        } else if (marker.type === "TERLAMBAT") {
          shortCode = "DT";
          lateCount++;
        } else if (marker.type === "SAKIT") shortCode = "S";
        else if (marker.type === "IZIN") shortCode = "I";
        else if (marker.type === "ABSEN" || marker.type === "ALPA") {
          shortCode = "-";
          absentCount++;
        }
        compiledRow.push(shortCode);
      }

      compiledRow.push(onTimeCount, lateCount, absentCount);
      return compiledRow;
    });

    await exportReportToWord({
      profile,
      title: "REKAPITULASI KEHADIRAN SISWA BULANAN",
      subtitle: `Periode: ${MONTH_NAMES[selectedMonth]} ${selectedYear}  |  Filter Kelas: ${classLabel}`,
      filename: `Rekap_Absensi_Spreadsheet_${MONTH_NAMES[selectedMonth]}_${selectedYear}`,
      orientation: "landscape",
      compact: true,
      columns,
      rows,
      footnote: "Keterangan: H = Hadir Tepat Waktu, DT = Datang Terlambat, S = Sakit, I = Izin, - = Belum Absen/Alpa, ✕ = Akhir Pekan, L = Hari Libur.",
      cellStyle: (_rowIdx, colIdx, val) => {
        if (colIdx >= 4 && colIdx < 4 + dateMeta.length) {
          const meta = dateMeta[colIdx - 4];
          if (meta?.isWk) return "background:#ffe4e6;color:#e11d48;";
          if (meta?.holidayLabel) return "background:#fef9c3;color:#a16207;";
          if (val === "H") return "color:#047857;font-weight:bold;";
          if (val === "DT") return "color:#b45309;font-weight:bold;";
          if (val === "S") return "color:#1d4ed8;font-weight:bold;";
          if (val === "I") return "color:#7c3aed;font-weight:bold;";
        }
        return "";
      },
    });
  };

  return (
    <div className="space-y-6" id="rekap-spreadsheet-tab">

      {/* Header Info */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800">📊 Rekapitulasi Kehadiran (Spreadsheet View)</h2>
          <p className="text-xs text-slate-500">
            Format spreadsheet komparatif yang memetakan aktivitas harian siswa. Kolom Sabtu & Minggu berwarna merah secara otomatis.
          </p>
        </div>

        {/* Downloader & Clear actions */}
        <div className="flex flex-wrap items-center gap-3">
          {onClearAllRecords && (
            <button
              id="btn-rekap-clear-logs"
              onClick={() => setShowClearConfirm(true)}
              disabled={records.length === 0}
              className="flex items-center gap-1.5 px-3.5 py-2 border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-not-allowed rounded-xl text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Hapus Semua Data Absen
            </button>
          )}

          <button
            id="btn-download-spreadsheet-rekap"
            onClick={handleDownloadSpreadsheet}
            disabled={filteredStudents.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-xs font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Unduh Excel (.xlsx)
          </button>

          <button
            id="btn-download-spreadsheet-word"
            type="button"
            onClick={() => void handleDownloadWordSpreadsheet()}
            disabled={filteredStudents.length === 0}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-xs font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" /> Unduh Word (.doc)
          </button>
        </div>
      </div>

      {/* Filter and Matrix configuration row */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-4 flex flex-wrap gap-4 justify-between items-center">

        {/* Search, Class & Sort Selection */}
        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <div className="relative w-full sm:w-56">
            <Search className="absolute left-3 top-2 w-4 h-4 text-slate-400" />
            <input
              id="search-rekap-spreadsheet"
              type="text"
              placeholder="Cari nama / NIS..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:ring-1 focus:ring-blue-500 focus:outline-none text-slate-700"
            />
          </div>

          <select
            id="filter-kelas-rekap-select"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold focus:ring-1 focus:ring-blue-500 text-slate-700 cursor-pointer"
          >
            <option value="Semua">Semua Kelas</option>
            {classesList.map((cls) => (
              <option key={cls} value={cls}>{cls}</option>
            ))}
          </select>

          <select
            id="sort-rekap-select"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as "A-Z" | "Z-A")}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold focus:ring-1 focus:ring-blue-500 text-slate-700 cursor-pointer"
          >
            <option value="A-Z">Urut A s/d Z</option>
            <option value="Z-A">Urut Z s/d A</option>
          </select>
        </div>

        {/* Date Month & Year Configurator */}
        <div className="flex flex-wrap items-center gap-2">
          <CalendarDays className="w-4 h-4 text-slate-400" />
          <span className="text-xs font-semibold text-slate-600">Pilih Bulan:</span>

          <select
            id="rekap-month-select"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 border-none rounded-lg text-xs font-bold text-slate-700 cursor-pointer"
          >
            {MONTH_NAMES.map((mName, mIdx) => (
              <option key={mIdx} value={mIdx}>{mName}</option>
            ))}
          </select>

          <select
            id="rekap-year-select"
            value={selectedYear}
            onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 border-none rounded-lg text-xs font-bold text-slate-700 cursor-pointer"
          >
            {YEARS_LIST.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Sheet view matrix legends */}
      <div className="bg-slate-50 rounded-xl p-3 px-4 border border-slate-200/60 flex flex-wrap gap-x-4 gap-y-2 text-[10px] font-semibold text-slate-500 justify-between items-center">
        <span className="text-slate-700 font-bold">Inisial Legenda Spreadsheet:</span>
        <div className="flex flex-wrap gap-x-4 gap-y-2 p-1 bg-slate-50 border border-slate-100 rounded-lg">
          <span className="flex items-center gap-1.5">
            <span className="w-5 h-4.5 rounded bg-emerald-500 text-white font-mono flex items-center justify-center font-bold text-[9px]">H</span>
            <span>Hadir Tepat Waktu</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-5 h-4.5 rounded bg-amber-500 text-white font-mono flex items-center justify-center font-bold text-[9px]">DT</span>
            <span>Mangkir Terlambat (DT)</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-5 h-4.5 rounded bg-blue-500 text-white font-mono flex items-center justify-center font-bold text-[9px]">S</span>
            <span>Sakit (S)</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-5 h-4.5 rounded bg-amber-400 text-white font-mono flex items-center justify-center font-bold text-[9px]">I</span>
            <span>Izin (I)</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-5 h-4.5 rounded bg-rose-500 text-white font-mono flex items-center justify-center font-bold text-[9px]">A</span>
            <span>Alpa (A)</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-5 h-4.5 rounded bg-rose-100 border border-rose-200 text-rose-500 font-mono flex items-center justify-center font-bold text-[9px]">TA</span>
            <span>Tanpa Absensi</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-5 h-4.5 rounded bg-rose-100 border border-rose-200 text-rose-500 font-mono flex items-center justify-center font-bold text-[9px]">✕</span>
            <span>Libur Akhir Pekan</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-5 h-4.5 rounded bg-yellow-100 border border-yellow-200 text-yellow-700 font-mono flex items-center justify-center font-bold text-[8px]">LBR</span>
            <span>Hari Libur Sekolah</span>
          </span>
        </div>
      </div>

      {/* Spreadsheet grid display */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto max-h-[540px]">
          <table className="min-w-max border-collapse text-xs text-left" id="matrix-spreadsheet-table">
            <thead className="sticky top-0 z-20 select-none">
              <tr className="bg-slate-100 border-b border-slate-200 text-stone-600">
                <th className="py-2.5 px-3 border border-slate-200 font-bold text-center sticky left-0 z-30 bg-slate-100 w-12 text-[10px]">No</th>
                <th className="py-2.5 px-3 border border-slate-200 font-bold sticky left-12 z-30 bg-slate-100 w-24 text-[10px]">NIS</th>
                <th className="py-2.5 px-4 border border-slate-200 font-bold sticky left-36 z-30 bg-slate-100 w-44 text-[10px]">Nama Siswa</th>
                <th className="py-2.5 px-3 border border-slate-200 font-bold text-center w-20 text-[10px] bg-slate-100">Kelas</th>

                {dateMeta.map((meta) => (
                  <th
                    key={meta.dateStr}
                    className={`text-center p-1 border border-slate-200 text-[10px] w-12 font-bold select-none ${
                      meta.isWk
                        ? "bg-rose-100 border-rose-200 text-rose-700"
                        : meta.holidayLabel
                          ? "bg-yellow-100 border-yellow-200 text-yellow-700"
                          : "bg-slate-50 text-slate-500"
                    }`}
                    title={meta.shortTitle}
                  >
                    <div className="text-[8px] uppercase tracking-tighter leading-none">{meta.shortDay}</div>
                    <div className="text-[11px] font-mono leading-none font-extrabold mt-0.5">{meta.dayNum}</div>
                  </th>
                ))}

                <th className="p-1.5 border border-slate-200 bg-emerald-50 text-emerald-700 font-bold text-center text-[10px] w-14">H</th>
                <th className="p-1.5 border border-slate-200 bg-amber-50 text-amber-700 font-bold text-center text-[10px] w-14">DT</th>
                <th className="p-1.5 border border-slate-200 bg-rose-50 text-rose-700 font-bold text-center text-[10px] w-14">TA</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-200 font-mono text-[11px]">
              {visibleStudents.length === 0 ? (
                <tr>
                  <td colSpan={4 + dateMeta.length + 3} className="text-center py-12 text-slate-400 font-sans">
                    <Calendar className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    Belum ada data siswa untuk ditampilkan.
                  </td>
                </tr>
              ) : (
                visibleStudents.map((siswa, idx) => (
                  <RekapRow
                    key={siswa.nis}
                    rowNumber={startIndex + idx + 1}
                    siswa={siswa}
                    dateMeta={dateMeta}
                    studentMap={recordMap.get(siswa.nis)}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination & statistics footer */}
        <div className="bg-slate-50 px-5 py-3 border-t border-slate-200/80 flex flex-col lg:flex-row gap-3 justify-between items-center text-xs font-semibold text-slate-500">
          <div className="flex flex-wrap items-center gap-3 font-sans">
            <span className="flex items-center gap-1.5">
              <Info className="w-4 h-4 text-slate-400 shrink-0" />
              {filteredStudents.length === 0
                ? "Menampilkan 0 siswa"
                : `Menampilkan ${startIndex + 1}–${endIndex} dari ${filteredStudents.length} siswa`}
            </span>
            <span className="hidden sm:inline text-slate-300">|</span>
            <span className="font-mono text-slate-600 text-[11px]">
              {MONTH_NAMES[selectedMonth]} {selectedYear}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="rekap-page-size" className="text-[11px] font-semibold text-slate-500">
              Per halaman:
            </label>
            <select
              id="rekap-page-size"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer"
            >
              <option value={25}>25</option>
              <option value={30}>30</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={0}>Semua</option>
            </select>

            {pageSize !== 0 && totalPages > 1 && (
              <div className="flex items-center gap-1 ml-1">
                <button
                  id="btn-rekap-prev-page"
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  title="Halaman sebelumnya"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 font-mono text-[11px] font-bold text-slate-700 whitespace-nowrap">
                  Hal {safePage} / {totalPages}
                </span>
                <button
                  id="btn-rekap-next-page"
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  title="Halaman berikutnya"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CONFIRMATION POPUP */}
      {showClearConfirm && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full shadow-2xl border border-slate-100 overflow-hidden transform transition-all p-6 text-left">
            <div className="flex items-center gap-3 text-rose-600 mb-4">
              <div className="p-2 bg-rose-50 rounded-full">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-md font-bold text-slate-800">Hapus Semua Absensi?</h3>
            </div>

            <p className="text-xs text-slate-600 mb-6 leading-relaxed">
              Apakah Anda benar-benar yakin ingin menghapus <strong className="text-rose-600">SELURUH DATA ABSENSI</strong> siswa secara keseluruhan? Seluruh data riwayat rekap log masuk harian, status kehadiran, dan statistik kedisiplinan di semua bulan akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.
            </p>

            <div className="flex justify-end gap-3">
              <button
                id="btn-cancel-clear-rekap"
                onClick={() => setShowClearConfirm(false)}
                className="px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                id="btn-confirm-clear-rekap"
                onClick={() => {
                  onClearAllRecords?.();
                  setShowClearConfirm(false);
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-sm transition-colors cursor-pointer"
              >
                Ya, Hapus Semua
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
