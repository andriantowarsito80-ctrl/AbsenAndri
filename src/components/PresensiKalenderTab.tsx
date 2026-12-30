/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useDeferredValue, useEffect, useCallback } from "react";
import { Student, AttendanceRecord, SchoolProfile } from "../types";
import { getDatesForMonth, isWeekend, getHolidayLabel, formatShortDayDate, getDayName, formatIndonesianDate } from "../utils/dateUtils";
import {
  Search, Calendar, Info, AlertCircle, CalendarDays, Trash2, CalendarRange, ListFilter,
  UserX, Download, CheckCircle, ChevronLeft, ChevronRight, MessageCircle, FileText
} from "lucide-react";
import * as XLSX from "xlsx";
import RekapWAModal from "./RekapWAModal";
import { exportReportToWord } from "../utils/wordExport";

interface PresensiKalenderTabProps {
  students: Student[];
  records: AttendanceRecord[];
  profile: SchoolProfile;
  onUpdateAttendanceStatus: (nis: string, dateStr: string, status: "H" | "S" | "I" | "A" | "-") => void;
  onClearAllRecords?: () => void;
  mode: "rekap_wali_kelas" | "absen_manual";
}

interface DateMeta {
  dateStr: string;
  dayNum: string;
  dayName: string;
  shortDay: string;
  shortTitle: string;
  indonesianDate: string;
  isWk: boolean;
  holidayLabel: string | null;
}

interface CellStatus {
  code: string;
  label: string;
  type: "WEEKEND" | "HOLIDAY" | "HADIR" | "SAKIT" | "IZIN" | "ALPA" | "KOSONG";
  style: string;
}

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

const YEARS_LIST = Array.from({ length: 15 }, (_, i) => 2024 + i);

function resolveCellStatus(
  meta: DateMeta,
  studentMap: Map<string, AttendanceRecord> | undefined
): CellStatus {
  if (meta.isWk) {
    return { code: "✕", label: "Akhir Pekan", type: "WEEKEND", style: "bg-rose-50 text-rose-300 border-rose-100" };
  }

  if (meta.holidayLabel) {
    return { code: "LBR", label: meta.holidayLabel, type: "HOLIDAY", style: "bg-yellow-50 text-yellow-500 border-yellow-100 font-bold" };
  }

  const record = studentMap ? studentMap.get(meta.dateStr) : undefined;
  if (record) {
    const ket = record.keterangan;
    if (ket === "H" || ket === "DT") {
      return {
        code: "H",
        label: ket === "H" ? "Hadir (Tepat Waktu)" : `Hadir (Terlambat: ${record.menitTerlambat}m)`,
        type: "HADIR",
        style: "bg-emerald-500 text-white font-bold border-emerald-600 shadow-xs"
      };
    } else if (ket === "S") {
      return { code: "S", label: "Sakit", type: "SAKIT", style: "bg-blue-500 text-white font-bold border-blue-600 shadow-xs" };
    } else if (ket === "I") {
      return { code: "I", label: "Izin", type: "IZIN", style: "bg-amber-500 text-white font-bold border-amber-600 shadow-xs" };
    } else if (ket === "A") {
      return { code: "A", label: "Alpa / Tanpa Keterangan", type: "ALPA", style: "bg-rose-500 text-white font-bold border-rose-600 shadow-xs" };
    }
  }

  return { code: "-", label: "Belum absen", type: "KOSONG", style: "bg-slate-50 text-slate-400 hover:bg-slate-100 cursor-pointer" };
}

interface WaliKelasRowProps {
  rowNumber: number;
  siswa: Student;
  dateMeta: DateMeta[];
  studentMap: Map<string, AttendanceRecord> | undefined;
  activeEditDateStr: string | null;
  onCellClick: (nis: string, dateStr: string) => void;
  onStatusSelect: (nis: string, dateStr: string, status: "H" | "S" | "I" | "A" | "-") => void;
  onClosePopover: () => void;
}

const WaliKelasRow = React.memo(function WaliKelasRow({
  rowNumber,
  siswa,
  dateMeta,
  studentMap,
  activeEditDateStr,
  onCellClick,
  onStatusSelect,
  onClosePopover,
}: WaliKelasRowProps) {
  let totalHadir = 0;
  let totalSakit = 0;
  let totalIzin = 0;
  let totalAlpa = 0;

  const cells = dateMeta.map((meta) => {
    const cell = resolveCellStatus(meta, studentMap);
    if (!meta.isWk && !meta.holidayLabel) {
      if (cell.type === "HADIR") totalHadir++;
      else if (cell.type === "SAKIT") totalSakit++;
      else if (cell.type === "IZIN") totalIzin++;
      else if (cell.type === "ALPA") totalAlpa++;
    }
    return { meta, cell };
  });

  return (
    <tr className="group hover:bg-slate-50/70 transition-colors">
      <td className="py-2.5 px-3 border border-slate-200 text-center font-bold text-slate-400 bg-white group-hover:bg-slate-50 sticky left-0 z-10">{rowNumber}</td>
      <td className="py-2.5 px-3 border border-slate-200 font-bold text-slate-800 bg-white group-hover:bg-slate-50 sticky left-12 z-10 font-mono text-[11px]">{siswa.nis}</td>
      <td className="py-2.5 px-4 border border-slate-200 font-sans font-bold text-slate-800 bg-white group-hover:bg-slate-50 sticky left-36 z-10 truncate whitespace-nowrap text-xs">{siswa.nama}</td>
      <td className="py-2.5 px-3 border border-slate-200 font-sans text-center font-extrabold text-slate-500 bg-slate-50/50">{siswa.kelas}</td>

      {cells.map(({ meta, cell }) => {
        const isEditable = cell.type !== "WEEKEND" && cell.type !== "HOLIDAY";
        const isEditingThis = activeEditDateStr === meta.dateStr;

        return (
          <td
            key={meta.dateStr}
            onClick={isEditable ? () => onCellClick(siswa.nis, meta.dateStr) : undefined}
            className={`p-1 border border-slate-200 text-center align-middle font-mono select-none text-[11px] relative transition-colors ${cell.style} ${
              isEditable ? "cursor-pointer hover:ring-2 hover:ring-blue-500 hover:ring-inset hover:z-20" : ""
            } ${isEditingThis ? "z-40" : ""}`}
            title={`${siswa.nama} - ${meta.shortTitle}: ${cell.label}`}
          >
            {cell.code}

            {isEditingThis && (
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-slate-900 border border-slate-700 text-white rounded-xl shadow-2xl z-50 flex items-center p-1.5 gap-1.5 min-w-max">
                <button
                  id="btn-set-status-h"
                  onClick={(e) => {
                    e.stopPropagation();
                    onStatusSelect(siswa.nis, meta.dateStr, "H");
                  }}
                  className="w-7 h-7 bg-emerald-500 hover:bg-emerald-600 rounded-lg text-white font-extrabold flex items-center justify-center cursor-pointer text-xs"
                  title="Hadir (H)"
                >
                  H
                </button>
                <button
                  id="btn-set-status-s"
                  onClick={(e) => {
                    e.stopPropagation();
                    onStatusSelect(siswa.nis, meta.dateStr, "S");
                  }}
                  className="w-7 h-7 bg-blue-500 hover:bg-blue-600 rounded-lg text-white font-extrabold flex items-center justify-center cursor-pointer text-xs"
                  title="Sakit (S)"
                >
                  S
                </button>
                <button
                  id="btn-set-status-i"
                  onClick={(e) => {
                    e.stopPropagation();
                    onStatusSelect(siswa.nis, meta.dateStr, "I");
                  }}
                  className="w-7 h-7 bg-amber-500 hover:bg-amber-600 rounded-lg text-white font-extrabold flex items-center justify-center cursor-pointer text-xs"
                  title="Izin (I)"
                >
                  I
                </button>
                <button
                  id="btn-set-status-a"
                  onClick={(e) => {
                    e.stopPropagation();
                    onStatusSelect(siswa.nis, meta.dateStr, "A");
                  }}
                  className="w-7 h-7 bg-rose-500 hover:bg-rose-600 rounded-lg text-white font-extrabold flex items-center justify-center cursor-pointer text-xs"
                  title="Alpa (A)"
                >
                  A
                </button>
                <div className="w-px h-6 bg-slate-700/80"></div>
                <button
                  id="btn-set-status-reset"
                  onClick={(e) => {
                    e.stopPropagation();
                    onStatusSelect(siswa.nis, meta.dateStr, "-");
                  }}
                  className="w-7 h-7 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg text-slate-300 font-extrabold flex items-center justify-center cursor-pointer text-xs"
                  title="Reset / Kosongkan"
                >
                  -
                </button>
                <button
                  id="btn-set-status-close"
                  onClick={(e) => {
                    e.stopPropagation();
                    onClosePopover();
                  }}
                  className="w-5 h-5 bg-rose-500/10 text-rose-400 hover:bg-rose-500/30 rounded-full flex items-center justify-center cursor-pointer text-[10px]"
                  title="Tutup"
                >
                  ×
                </button>
              </div>
            )}
          </td>
        );
      })}

      <td className="py-2 px-1 border border-slate-200 bg-emerald-50/40 text-emerald-700 font-black text-center text-xs">{totalHadir}</td>
      <td className="py-2 px-1 border border-slate-200 bg-blue-50/40 text-blue-700 font-black text-center text-xs">{totalSakit}</td>
      <td className="py-2 px-1 border border-slate-200 bg-amber-50/40 text-amber-700 font-black text-center text-xs">{totalIzin}</td>
      <td className="py-2 px-1 border border-slate-200 bg-rose-50/40 text-rose-700 font-black text-center text-xs">{totalAlpa}</td>
    </tr>
  );
});

export default function PresensiKalenderTab({
  students,
  records,
  profile,
  onUpdateAttendanceStatus,
  onClearAllRecords,
  mode,
}: PresensiKalenderTabProps) {
  const isRekapWaliKelas = mode === "rekap_wali_kelas";

  // Navigation filters
  const [searchTerm, setSearchTerm] = useState("");
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [classFilter, setClassFilter] = useState("Semua");
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showRekapWA, setShowRekapWA] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Pagination state (30/page for calendar grid, 50/page for absen manual)
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(() => (isRekapWaliKelas ? 30 : 50));

  useEffect(() => {
    setPageSize(isRekapWaliKelas ? 30 : 50);
    setCurrentPage(1);
    setActiveEditCell(null);
  }, [isRekapWaliKelas]);

  // Date states - defaults to current system date
  const [selectedYear, setSelectedYear] = useState<number>(() => new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(() => new Date().getMonth());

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
        indonesianDate: formatIndonesianDate(dateStr),
        isWk: isWeekend(dateStr),
        holidayLabel: getHolidayLabel(dateStr, profile.holidayRanges),
      };
    });
  }, [selectedYear, selectedMonth, profile.holidayRanges]);

  const dateMetaMap = useMemo(() => {
    const map = new Map<string, DateMeta>();
    for (let i = 0; i < dateMeta.length; i++) {
      map.set(dateMeta[i].dateStr, dateMeta[i]);
    }
    return map;
  }, [dateMeta]);

  // Selected single date for "absen_manual" view
  const [selectedDateStr, setSelectedDateStr] = useState<string>(() => {
    const todayStr = new Date().toLocaleDateString("en-CA");
    const dates = getDatesForMonth(new Date().getFullYear(), new Date().getMonth());
    return dates.includes(todayStr) ? todayStr : (dates[0] || "");
  });

  // Automatically keep selectedDateStr in bounds of newly selected month/year
  useEffect(() => {
    if (dateMeta.length > 0) {
      const todayStr = new Date().toLocaleDateString("en-CA");
      setSelectedDateStr((prev) => {
        if (dateMetaMap.has(prev)) return prev;
        return dateMetaMap.has(todayStr) ? todayStr : dateMeta[0].dateStr;
      });
    }
  }, [dateMeta, dateMetaMap]);

  const selectedDateMeta = dateMetaMap.get(selectedDateStr);

  // Active cell edit selector state
  const [activeEditCell, setActiveEditCell] = useState<{ nis: string; dateStr: string } | null>(null);

  // Distinct classes list (memoized)
  const classesList = useMemo(
    () => Array.from(new Set(students.map((s) => s.kelas))).sort(),
    [students]
  );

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

  // Filtered and sorted students (memoized with deferred search)
  const filteredStudents = useMemo(() => {
    const q = deferredSearchTerm.trim().toLowerCase();
    return students
      .filter((s) => {
        const matchClass = classFilter === "Semua" || s.kelas === classFilter;
        if (!matchClass) return false;
        if (!q) return true;
        return s.nama.toLowerCase().includes(q) || s.nis.toLowerCase().includes(q);
      })
      .sort((a, b) => a.nama.localeCompare(b.nama));
  }, [students, deferredSearchTerm, classFilter]);

  // Students that did NOT scan the QR code for selectedDateStr
  const studentsNotScannedQR = useMemo(() => {
    if (isRekapWaliKelas) return [];
    return filteredStudents.filter((student) => {
      const studentMap = recordMap.get(student.nis);
      const r = studentMap ? studentMap.get(selectedDateStr) : undefined;
      return !(r !== undefined && !r.id.startsWith("manual-"));
    });
  }, [isRekapWaliKelas, filteredStudents, selectedDateStr, recordMap]);

  // Reset pagination on filter/date change
  useEffect(() => {
    setCurrentPage(1);
    setActiveEditCell(null);
  }, [deferredSearchTerm, classFilter, selectedMonth, selectedYear, selectedDateStr, pageSize]);

  // Pagination calculation for active mode
  const activeListLength = isRekapWaliKelas ? filteredStudents.length : studentsNotScannedQR.length;
  const effectivePageSize = pageSize === 0 ? Math.max(activeListLength, 1) : pageSize;
  const totalPages = Math.max(1, Math.ceil(activeListLength / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * effectivePageSize;
  const endIndex = Math.min(startIndex + effectivePageSize, activeListLength);

  const visibleGridStudents = useMemo(
    () => (isRekapWaliKelas ? filteredStudents.slice(startIndex, endIndex) : []),
    [isRekapWaliKelas, filteredStudents, startIndex, endIndex]
  );

  const visibleNonScanners = useMemo(
    () => (!isRekapWaliKelas ? studentsNotScannedQR.slice(startIndex, endIndex) : []),
    [isRekapWaliKelas, studentsNotScannedQR, startIndex, endIndex]
  );

  const getStatusOfNonScanner = useCallback((studentNis: string) => {
    const studentMap = recordMap.get(studentNis);
    const record = studentMap ? studentMap.get(selectedDateStr) : undefined;
    if (!record) {
      return { code: "A", label: "Tanpa Keterangan", type: "ALPA", style: "bg-rose-100 text-rose-800 border-rose-200" };
    }
    const ket = record.keterangan;
    if (ket === "H") {
      return { code: "H", label: "Hadir (Manual)", type: "HADIR", style: "bg-emerald-100 text-emerald-800 border-emerald-200" };
    } else if (ket === "S") {
      return { code: "S", label: "Sakit (S)", type: "SAKIT", style: "bg-blue-100 text-blue-800 border-blue-200" };
    } else if (ket === "I") {
      return { code: "I", label: "Izin (I)", type: "IZIN", style: "bg-amber-100 text-amber-800 border-amber-200" };
    }
    return { code: "A", label: "Tanpa Keterangan", type: "ALPA", style: "bg-rose-100 text-rose-800 border-rose-200" };
  }, [recordMap, selectedDateStr]);

  const statsNonScanners = useMemo(() => {
    let total = studentsNotScannedQR.length;
    let countA = 0;
    let countS = 0;
    let countI = 0;
    let countH = 0;

    for (let i = 0; i < studentsNotScannedQR.length; i++) {
      const s = studentsNotScannedQR[i];
      const studentMap = recordMap.get(s.nis);
      const rec = studentMap ? studentMap.get(selectedDateStr) : undefined;
      if (!rec || rec.keterangan === "A") countA++;
      else if (rec.keterangan === "S") countS++;
      else if (rec.keterangan === "I") countI++;
      else if (rec.keterangan === "H") countH++;
    }

    return { total, A: countA, S: countS, I: countI, H: countH };
  }, [studentsNotScannedQR, recordMap, selectedDateStr]);

  const handleExportNonScanners = () => {
    setExportError(null);
    try {
      const exportData = studentsNotScannedQR.map((s, index) => {
        const stat = getStatusOfNonScanner(s.nis);
        return {
          "No": index + 1,
          "NIS": s.nis,
          "Nama Siswa": s.nama,
          "Kelas": s.kelas,
          "Keterangan": stat.label,
          "Status": stat.code
        };
      });

      const ws = XLSX.utils.json_to_sheet(exportData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Tidak Absen QR");
      XLSX.writeFile(wb, `Siswa_Tidak_Absen_QR_${selectedDateStr}.xlsx`);
    } catch (err) {
      console.error("Gagal mengekspor data siswa tidak absen:", err);
      setExportError("Gagal mengekspor daftar absen manual. Silakan coba lagi.");
    }
  };

  // Excel export ALWAYS includes ALL filteredStudents (not just current page)
  const handleExportMonthlyJournal = () => {
    setExportError(null);
    try {
      const exportData = filteredStudents.map((siswa, index) => {
        const studentMap = recordMap.get(siswa.nis);
        let totalH = 0;
        let totalS = 0;
        let totalI = 0;
        let totalA = 0;

        const rowData: Record<string, string | number> = {
          "No": index + 1,
          "NIS": siswa.nis,
          "Nama Siswa": siswa.nama,
          "Kelas": siswa.kelas,
        };

        for (let i = 0; i < dateMeta.length; i++) {
          const meta = dateMeta[i];
          const cell = resolveCellStatus(meta, studentMap);
          let codeValue = cell.code;

          if (cell.type === "WEEKEND") {
            codeValue = "✕";
          } else if (cell.type === "HOLIDAY") {
            codeValue = "LBR";
          } else {
            if (cell.type === "HADIR") totalH++;
            else if (cell.type === "SAKIT") totalS++;
            else if (cell.type === "IZIN") totalI++;
            else if (cell.type === "ALPA") totalA++;
          }

          rowData[`Tanggal ${meta.dayNum}`] = codeValue;
        }

        rowData["Total Hadir (H)"] = totalH;
        rowData["Total Sakit (S)"] = totalS;
        rowData["Total Izin (I)"] = totalI;
        rowData["Total Alpa (A)"] = totalA;

        return rowData;
      });

      const ws = XLSX.utils.json_to_sheet(exportData);
      const colWidths = [
        { wch: 6 },
        { wch: 15 },
        { wch: 30 },
        { wch: 12 },
      ];
      dateMeta.forEach(() => {
        colWidths.push({ wch: 5 });
      });
      colWidths.push({ wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 });
      ws["!cols"] = colWidths;

      const wb = XLSX.utils.book_new();
      const monthLabel = MONTH_NAMES[selectedMonth].toUpperCase();
      const fileClassLabel = classFilter === "Semua" ? "SEMUA_KELAS" : `KELAS_${classFilter.toUpperCase()}`;
      XLSX.utils.book_append_sheet(wb, ws, "Jurnal Presensi");
      XLSX.writeFile(wb, `JURNAL_PRESENSI_${fileClassLabel}_${monthLabel}_${selectedYear}.xlsx`);
    } catch (err) {
      console.error("Gagal mengekspor data jurnal bulanan:", err);
      setExportError("Gagal mengunduh laporan jurnal. Silakan coba lagi.");
    }
  };

  const handleExportNonScannersWord = async () => {
    setExportError(null);
    try {
      const classLabel = classFilter === "Semua" ? "Semua Kelas" : `Kelas ${classFilter}`;
      const dateLabel = selectedDateMeta?.indonesianDate || selectedDateStr;

      await exportReportToWord({
        profile,
        title: "LAPORAN SISWA BELUM SCAN QR / ABSEN MANUAL",
        subtitle: `Tanggal: ${dateLabel}  |  Filter Kelas: ${classLabel}`,
        filename: `Siswa_Tidak_Absen_QR_${selectedDateStr}`,
        orientation: "portrait",
        summary: [
          { label: "Total Belum Scan", value: `${statsNonScanners.total} Siswa` },
          { label: "Alpa / TA", value: `${statsNonScanners.A} Siswa` },
          { label: "Sakit (S)", value: `${statsNonScanners.S} Siswa` },
          { label: "Izin (I)", value: `${statsNonScanners.I} Siswa` },
          { label: "Hadir Manual", value: `${statsNonScanners.H} Siswa` },
        ],
        columns: [
          { label: "No", align: "center", width: "32px" },
          { label: "NIS", align: "center", width: "80px" },
          { label: "Nama Siswa", align: "left" },
          { label: "Kelas", align: "center", width: "62px" },
          { label: "Keterangan", align: "center", width: "120px" },
          { label: "Status", align: "center", width: "52px" },
        ],
        rows: studentsNotScannedQR.map((s, idx) => {
          const stat = getStatusOfNonScanner(s.nis);
          return [idx + 1, s.nis, s.nama, s.kelas, stat.label, stat.code];
        }),
        cellStyle: (_rowIdx, colIdx, val) => {
          if (colIdx === 5) {
            if (val === "H") return "color:#047857;font-weight:bold;";
            if (val === "S") return "color:#1d4ed8;font-weight:bold;";
            if (val === "I") return "color:#b45309;font-weight:bold;";
            if (val === "A") return "color:#be123c;font-weight:bold;";
          }
          return "";
        },
      });
    } catch (err) {
      console.error("Gagal mengekspor Word absen manual:", err);
      setExportError("Gagal mengunduh laporan Word absen manual. Silakan coba lagi.");
    }
  };

  const handleExportMonthlyJournalWord = async () => {
    setExportError(null);
    try {
      const classLabel = classFilter === "Semua" ? "Semua Kelas" : `Kelas ${classFilter}`;
      const monthLabel = MONTH_NAMES[selectedMonth].toUpperCase();
      const fileClassLabel = classFilter === "Semua" ? "SEMUA_KELAS" : `KELAS_${classFilter.toUpperCase()}`;

      const columns = [
        { label: "No", align: "center" as const, width: "22px" },
        { label: "NIS", align: "center" as const, width: "52px" },
        { label: "Nama Siswa", align: "left" as const, width: "118px" },
        { label: "Kls", align: "center" as const, width: "36px" },
        ...dateMeta.map((meta) => ({
          label: meta.dayNum,
          align: "center" as const,
          width: "16px",
          isHeaderSmall: true,
        })),
        { label: "H", align: "center" as const, width: "20px" },
        { label: "S", align: "center" as const, width: "20px" },
        { label: "I", align: "center" as const, width: "20px" },
        { label: "A", align: "center" as const, width: "20px" },
      ];

      const rows = filteredStudents.map((siswa, idx) => {
        const studentMap = recordMap.get(siswa.nis);
        let totalH = 0;
        let totalS = 0;
        let totalI = 0;
        let totalA = 0;
        const rowVals: Array<string | number> = [idx + 1, siswa.nis, siswa.nama, siswa.kelas];

        for (let i = 0; i < dateMeta.length; i++) {
          const meta = dateMeta[i];
          const cell = resolveCellStatus(meta, studentMap);
          let codeValue = cell.code;
          if (cell.type === "WEEKEND") codeValue = "✕";
          else if (cell.type === "HOLIDAY") codeValue = "L";
          else {
            if (cell.type === "HADIR") totalH++;
            else if (cell.type === "SAKIT") totalS++;
            else if (cell.type === "IZIN") totalI++;
            else if (cell.type === "ALPA") totalA++;
          }
          rowVals.push(codeValue);
        }

        rowVals.push(totalH, totalS, totalI, totalA);
        return rowVals;
      });

      await exportReportToWord({
        profile,
        title: "JURNAL PRESENSI & REKAP WALI KELAS BULANAN",
        subtitle: `Periode: ${MONTH_NAMES[selectedMonth]} ${selectedYear}  |  Filter Kelas: ${classLabel}`,
        filename: `JURNAL_PRESENSI_${fileClassLabel}_${monthLabel}_${selectedYear}`,
        orientation: "landscape",
        compact: true,
        columns,
        rows,
        footnote: "Keterangan: H = Hadir, S = Sakit, I = Izin, A = Alpa/Tanpa Keterangan, - = Belum Absen, ✕ = Akhir Pekan, L = Hari Libur.",
        cellStyle: (_rowIdx, colIdx, val) => {
          if (colIdx >= 4 && colIdx < 4 + dateMeta.length) {
            const meta = dateMeta[colIdx - 4];
            if (meta?.isWk) return "background:#ffe4e6;color:#e11d48;";
            if (meta?.holidayLabel) return "background:#fef9c3;color:#a16207;";
            if (val === "H") return "color:#047857;font-weight:bold;";
            if (val === "S") return "color:#1d4ed8;font-weight:bold;";
            if (val === "I") return "color:#b45309;font-weight:bold;";
            if (val === "A") return "color:#be123c;font-weight:bold;";
          }
          return "";
        },
      });
    } catch (err) {
      console.error("Gagal mengekspor Word jurnal bulanan:", err);
      setExportError("Gagal mengunduh laporan Word jurnal bulanan. Silakan coba lagi.");
    }
  };

  const handleCellClick = useCallback((nis: string, dateStr: string) => {
    const meta = dateMetaMap.get(dateStr);
    if (!meta || meta.isWk || meta.holidayLabel) return;
    setActiveEditCell({ nis, dateStr });
  }, [dateMetaMap]);

  const handleStatusSelect = useCallback((nis: string, dateStr: string, status: "H" | "S" | "I" | "A" | "-") => {
    onUpdateAttendanceStatus(nis, dateStr, status);
    setActiveEditCell(null);
  }, [onUpdateAttendanceStatus]);

  const handleClosePopover = useCallback(() => {
    setActiveEditCell(null);
  }, []);

  return (
    <div className="space-y-6" id="monitoring-presensi-wali-kelas-tab">

      {/* Tab Accent Header */}
      <div
        className={`flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 p-6 rounded-3xl text-white shadow-md ${
          isRekapWaliKelas
            ? "bg-gradient-to-r from-blue-700 to-blue-900"
            : "bg-gradient-to-r from-rose-600 to-rose-800"
        }`}
      >
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            {isRekapWaliKelas ? (
              <CalendarDays className="w-4 h-4 text-amber-300 shrink-0" />
            ) : (
              <UserX className="w-4 h-4 text-amber-200 shrink-0" />
            )}
            <span className="text-[10px] uppercase font-bold tracking-widest bg-white/20 px-2 py-0.5 rounded-full text-white/90">
              {isRekapWaliKelas ? "Wali Kelas & Seksi Absensi" : "Input Kehadiran Manual"}
            </span>
          </div>
          <h2 className="text-xl md:text-2xl font-black font-display tracking-tight">
            {isRekapWaliKelas ? "Rekap Wali Kelas" : "Absen Manual"}
          </h2>
          <p className="text-xs text-white/90 leading-relaxed font-medium">
            {isRekapWaliKelas ? (
              <>
                Grid kalender bulanan bagi wali kelas untuk merekap dan mengedit status kesakitan, perizinan, atau ketidakhadiran (S, I, A). Siswa yang memindai QR code otomatis tercatat <strong>H (Hadir)</strong>.
              </>
            ) : (
              <>
                Daftar siswa yang belum memindai QR Code pada tanggal terpilih untuk pengisian absensi manual cepat (<strong>H</strong>, <strong>S</strong>, <strong>I</strong>, atau <strong>A</strong>).
              </>
            )}
          </p>
        </div>

        {/* Summary widget info */}
        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-3 px-4 border border-white/20 text-xs flex flex-wrap gap-4 shrink-0 font-medium">
          <div className="space-y-0.5">
            <span className="text-white/75 block text-[9.5px] uppercase font-bold tracking-wider">
              {isRekapWaliKelas ? "Aktif Di Kalender" : "Tanggal Dipilih"}
            </span>
            <span className="text-white font-bold whitespace-nowrap">
              {isRekapWaliKelas
                ? `${MONTH_NAMES[selectedMonth]} ${selectedYear}`
                : selectedDateMeta?.indonesianDate || `${MONTH_NAMES[selectedMonth]} ${selectedYear}`}
            </span>
          </div>
          <div className="w-px bg-white/20 hidden sm:block"></div>
          <div className="space-y-0.5">
            <span className="text-white/75 block text-[9.5px] uppercase font-bold tracking-wider">
              {isRekapWaliKelas ? "Total Terdaftar" : "Belum Scan QR"}
            </span>
            <span className="text-white font-mono font-bold text-center block bg-white/20 px-2 py-0.5 rounded whitespace-nowrap">
              {isRekapWaliKelas ? `${filteredStudents.length} Siswa` : `${statsNonScanners.total} Siswa`}
            </span>
          </div>
        </div>
      </div>

      {exportError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {exportError}
          </span>
          <button
            type="button"
            onClick={() => setExportError(null)}
            className="text-rose-500 hover:text-rose-700 font-bold cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {isRekapWaliKelas ? (
        <>
          {/* Control Filters Area */}
          <div className="bg-white rounded-2xl shadow-xs border border-slate-100 p-4 flex flex-wrap gap-4 items-center justify-between">
            <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
              <div className="relative w-full sm:w-60">
                <Search className="absolute left-3.5 top-2.5 w-4 h-4 text-slate-400" />
                <input
                  id="search-presensi-kalender"
                  type="text"
                  placeholder="Cari nama atau NIS siswa..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white rounded-xl text-xs font-semibold focus:outline-none text-slate-700 transition-all placeholder:text-slate-400"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <ListFilter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  id="filter-kelas-kalender-select"
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl text-xs font-bold text-slate-700 transition-colors cursor-pointer"
                >
                  <option value="Semua">Semua Kelas</option>
                  {classesList.map((cls) => (
                    <option key={cls} value={cls}>{cls}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-3">
                <CalendarDays className="w-4 h-4 text-slate-500" />
                <span className="text-xs font-bold text-slate-600 whitespace-nowrap">Kalender Periode:</span>

                <div className="flex bg-slate-100 p-1 rounded-xl gap-1">
                  <select
                    id="kalender-month-select"
                    value={selectedMonth}
                    onChange={(e) => {
                      setSelectedMonth(parseInt(e.target.value, 10));
                      setActiveEditCell(null);
                    }}
                    className="bg-transparent border-none text-xs font-extrabold text-slate-700 px-3 py-1 focus:ring-0 cursor-pointer focus:outline-none"
                  >
                    {MONTH_NAMES.map((mName, mIdx) => (
                      <option key={mIdx} value={mIdx}>{mName}</option>
                    ))}
                  </select>

                  <select
                    id="kalender-year-select"
                    value={selectedYear}
                    onChange={(e) => {
                      setSelectedYear(parseInt(e.target.value, 10));
                      setActiveEditCell(null);
                    }}
                    className="bg-transparent border-none text-xs font-extrabold text-slate-700 px-2.5 py-1 focus:ring-0 cursor-pointer focus:outline-none"
                  >
                    {YEARS_LIST.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
              </div>

              {onClearAllRecords && (
                <button
                  id="btn-presensi-clear-logs"
                  onClick={() => setShowClearConfirm(true)}
                  disabled={records.length === 0}
                  className="flex items-center gap-1.5 px-3.5 py-2 border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-not-allowed rounded-xl text-xs font-semibold cursor-pointer whitespace-nowrap"
                  title="Hapus seluruh data absensi tersimpan"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Hapus Semua Data Absen
                </button>
              )}

              <button
                id="btn-export-jurnal-bulanan"
                onClick={handleExportMonthlyJournal}
                disabled={filteredStudents.length === 0}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-xs font-black shadow-xs hover:shadow-md active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                title="Download dan ekspor laporan jurnal presensi Excel"
              >
                <Download className="w-3.5 h-3.5" /> Excel (.xlsx)
              </button>

              <button
                id="btn-export-jurnal-bulanan-word"
                type="button"
                onClick={() => void handleExportMonthlyJournalWord()}
                disabled={filteredStudents.length === 0}
                className="flex items-center gap-2 px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-xs font-black shadow-xs hover:shadow-md active:scale-95 transition-all cursor-pointer whitespace-nowrap"
                title="Download laporan jurnal presensi Word lengkap dengan kop surat dan tanda tangan kepala sekolah"
              >
                <FileText className="w-3.5 h-3.5" /> Unduh Word (.doc)
              </button>
            </div>
          </div>

          {/* Legend Information Row */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-col md:flex-row gap-4 items-start md:items-center justify-between">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-[11px] font-bold text-slate-600">
              <span className="text-slate-800 text-xs font-black">Indikator Presensi:</span>

              <div className="flex items-center gap-1.5">
                <span className="w-6 h-5.5 rounded-lg bg-emerald-500 text-white flex items-center justify-center font-black shadow-xs font-mono">H</span>
                <span>Hadir (Absen Barcode / Manual)</span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="w-6 h-5.5 rounded-lg bg-blue-500 text-white flex items-center justify-center font-black shadow-xs font-mono">S</span>
                <span>Sakit (S)</span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="w-6 h-5.5 rounded-lg bg-amber-500 text-white flex items-center justify-center font-black shadow-xs font-mono">I</span>
                <span>Izin (I)</span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="w-6 h-5.5 rounded-lg bg-rose-500 text-white flex items-center justify-center font-black shadow-xs font-mono">A</span>
                <span>Alpa / Tanpa Keterangan (A)</span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="w-6 h-5.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-400 flex items-center justify-center font-bold font-mono">-</span>
                <span>Belum Absen</span>
              </div>
            </div>

            <div className="text-[10px] font-bold text-slate-400 bg-white shadow-2xs p-2 rounded-xl border border-slate-100 flex items-center gap-1 shrink-0 self-end md:self-auto leading-none">
              <Info className="w-3.5 h-3.5 text-blue-500 shrink-0" /> Klik sel tanggal biasa untuk mengedit status siswa
            </div>
          </div>

          {/* Master Interactive Table Grid */}
          <div className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden relative">
            <div className="overflow-x-auto max-h-[550px]">
              <table className="min-w-max border-collapse text-xs text-left">
                <thead className="sticky top-0 z-20 select-none">
                  <tr className="bg-slate-100 text-slate-600 border-b border-slate-200">
                    <th className="py-3 px-3 border border-slate-200 font-bold text-center sticky left-0 z-30 bg-slate-100 w-12 text-[10px]">No</th>
                    <th className="py-3 px-3 border border-slate-200 font-bold sticky left-12 z-30 bg-slate-100 w-24 text-[10px]">NIS</th>
                    <th className="py-3 px-4 border border-slate-200 font-bold sticky left-36 z-30 bg-slate-100 w-48 text-[10px]">Nama Siswa</th>
                    <th className="py-3 px-3 border border-slate-200 font-bold text-center w-20 text-[10px] bg-slate-100">Kelas</th>

                    {dateMeta.map((meta) => (
                      <th
                        key={meta.dateStr}
                        className={`text-center p-1.5 border border-slate-200 text-[10px] w-12 font-bold ${
                          meta.isWk
                            ? "bg-rose-100 border-rose-200 text-rose-700"
                            : meta.holidayLabel
                              ? "bg-yellow-100 border-yellow-200 text-yellow-700"
                              : "bg-slate-50 text-slate-500"
                        }`}
                        title={meta.shortTitle}
                      >
                        <div className="text-[7.5px] uppercase tracking-wider leading-none">{meta.shortDay}</div>
                        <div className="text-[11px] font-mono leading-none font-black mt-0.5">{meta.dayNum}</div>
                      </th>
                    ))}

                    <th className="p-1 px-2 border border-slate-200 bg-emerald-50 text-emerald-800 font-black text-center text-[10px] w-14">H</th>
                    <th className="p-1 px-2 border border-slate-200 bg-blue-50 text-blue-800 font-black text-center text-[10px] w-14">S</th>
                    <th className="p-1 px-2 border border-slate-200 bg-amber-50 text-amber-800 font-black text-center text-[10px] w-14">I</th>
                    <th className="p-1 px-2 border border-slate-200 bg-rose-50 text-rose-800 font-black text-center text-[10px] w-14">A</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200 font-mono text-stone-700">
                  {visibleGridStudents.length === 0 ? (
                    <tr>
                      <td colSpan={4 + dateMeta.length + 4} className="text-center py-16 text-slate-400 font-sans">
                        <CalendarRange className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                        <p className="font-bold text-slate-500 text-sm">Siswa Tidak Ditemukan</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">Sesuaikan kata kunci pencarian atau filter kelas Anda.</p>
                      </td>
                    </tr>
                  ) : (
                    visibleGridStudents.map((siswa, idx) => (
                      <WaliKelasRow
                        key={siswa.nis}
                        rowNumber={startIndex + idx + 1}
                        siswa={siswa}
                        dateMeta={dateMeta}
                        studentMap={recordMap.get(siswa.nis)}
                        activeEditDateStr={activeEditCell?.nis === siswa.nis ? activeEditCell.dateStr : null}
                        onCellClick={handleCellClick}
                        onStatusSelect={handleStatusSelect}
                        onClosePopover={handleClosePopover}
                      />
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Click-outside backdrop when editing cell dropdown */}
            {activeEditCell && (
              <div
                onClick={handleClosePopover}
                className="fixed inset-0 z-30 bg-transparent"
              />
            )}

            <div className="bg-slate-50 px-6 py-3.5 border-t border-slate-200 flex flex-col lg:flex-row gap-3 justify-between items-center text-xs font-bold text-slate-500">
              <div className="flex flex-wrap items-center gap-2 font-sans font-semibold text-slate-500">
                <Info className="w-4 h-4 text-blue-500 shrink-0" />
                <span>
                  {filteredStudents.length === 0
                    ? "Menampilkan 0 siswa"
                    : `Menampilkan ${startIndex + 1}–${endIndex} dari ${filteredStudents.length} siswa`}
                </span>
                <span className="hidden sm:inline text-slate-300">|</span>
                <span className="font-mono text-slate-600 text-[11px]">
                  {MONTH_NAMES[selectedMonth]} {selectedYear} • {classFilter === "Semua" ? "Seluruh Kelas" : `Kelas ${classFilter}`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="wali-kelas-page-size" className="text-[11px] font-semibold text-slate-500">
                  Per halaman:
                </label>
                <select
                  id="wali-kelas-page-size"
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
                      id="btn-wali-prev-page"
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
                      id="btn-wali-next-page"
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
        </>
      ) : (
        <div className="space-y-6" id="rekap-siswa-tidak-absen-qr-view">

          {/* Non-Scanner Control Filter Bar */}
          <div className="bg-white rounded-2xl shadow-xs border border-slate-100 p-4 flex flex-col lg:flex-row gap-4 items-center justify-between">
            <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
              <div className="relative w-full sm:w-60">
                <Search className="absolute left-3.5 top-2.5 w-4 h-4 text-slate-400" />
                <input
                  id="search-tidak-absen"
                  type="text"
                  placeholder="Cari nama atau NIS siswa..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 focus:border-blue-500 focus:bg-white rounded-xl text-xs font-semibold focus:outline-none text-slate-700 transition-all placeholder:text-slate-400"
                />
              </div>

              <div className="flex items-center gap-1.5 flex-none">
                <ListFilter className="w-3.5 h-3.5 text-slate-400" />
                <select
                  id="filter-kelas-tidak-absen"
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="px-3 py-2 bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl text-xs font-bold text-slate-700 transition-colors cursor-pointer"
                >
                  <option value="Semua">Semua Kelas</option>
                  {classesList.map((cls) => (
                    <option key={cls} value={cls}>{cls}</option>
                  ))}
                </select>
              </div>

              <div className="flex bg-slate-100 p-1 rounded-xl gap-1 items-center flex-none">
                <select
                  id="ta-month-select"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
                  className="bg-transparent border-none text-xs font-extrabold text-slate-700 px-2 py-0.5 focus:ring-0 cursor-pointer"
                >
                  {MONTH_NAMES.map((mName, mIdx) => (
                    <option key={mIdx} value={mIdx}>{mName}</option>
                  ))}
                </select>

                <select
                  id="ta-year-select"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
                  className="bg-transparent border-none text-xs font-extrabold text-slate-700 px-1.5 py-0.5 focus:ring-0 cursor-pointer"
                >
                  {YEARS_LIST.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl">
                <Calendar className="w-4 h-4 text-rose-500" />
                <span className="text-[11px] font-extrabold text-slate-500 whitespace-nowrap">Tanggal Terpilih:</span>
                <select
                  id="ta-date-select"
                  value={selectedDateStr}
                  onChange={(e) => setSelectedDateStr(e.target.value)}
                  className="bg-transparent border-none text-xs font-black text-rose-700 focus:outline-none focus:ring-0 cursor-pointer p-0 pr-6"
                >
                  {dateMeta.map((meta) => {
                    let suffix = "";
                    if (meta.isWk) suffix = " (Akhir Pekan)";
                    else if (meta.holidayLabel) suffix = ` (${meta.holidayLabel})`;
                    return (
                      <option key={meta.dateStr} value={meta.dateStr}>
                        {meta.dayName}, {meta.dayNum} {MONTH_NAMES[selectedMonth]} {selectedYear}{suffix}
                      </option>
                    );
                  })}
                </select>
              </div>

              <button
                id="btn-export-tidak-absen"
                onClick={handleExportNonScanners}
                disabled={studentsNotScannedQR.length === 0}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-xs font-extrabold shadow-xs transition-all cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" /> Ekspor (.xlsx)
              </button>

              <button
                id="btn-export-tidak-absen-word"
                type="button"
                onClick={() => void handleExportNonScannersWord()}
                disabled={studentsNotScannedQR.length === 0}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl text-xs font-extrabold shadow-xs transition-all cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" /> Unduh Word
              </button>

              <button
                id="btn-open-rekap-wa"
                type="button"
                onClick={() => setShowRekapWA(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold shadow-xs transition-all cursor-pointer whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" /> Rekap WA
              </button>
            </div>
          </div>

          {/* Quick Stats Summary Row */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
            <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl flex flex-col justify-center">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Belum Scan QR</span>
              <span className="text-xl font-black text-slate-800 font-mono mt-0.5">{statsNonScanners.total} Siswa</span>
            </div>

            <div className="bg-rose-50 border border-rose-100 p-4 rounded-2xl flex flex-col justify-center">
              <span className="text-[10px] font-bold text-rose-600/80 uppercase tracking-wider block">Tanpa Keterangan (A)</span>
              <span className="text-xl font-black text-rose-700 font-mono mt-0.5">{statsNonScanners.A} Siswa</span>
            </div>

            <div className="bg-blue-50 border border-blue-100 p-4 rounded-2xl flex flex-col justify-center">
              <span className="text-[10px] font-bold text-blue-600/80 uppercase tracking-wider block">Sakit (S)</span>
              <span className="text-xl font-black text-blue-700 font-mono mt-0.5">{statsNonScanners.S} Siswa</span>
            </div>

            <div className="bg-amber-50 border border-amber-100 p-4 rounded-2xl flex flex-col justify-center">
              <span className="text-[10px] font-bold text-amber-600/80 uppercase tracking-wider block">Izin (I)</span>
              <span className="text-xl font-black text-amber-700 font-mono mt-0.5">{statsNonScanners.I} Siswa</span>
            </div>

            <div className="bg-emerald-50 border border-emerald-100 p-4 rounded-2xl flex flex-col justify-center">
              <span className="text-[10px] font-bold text-emerald-600/80 uppercase tracking-wider block">Hadir Manual (H)</span>
              <span className="text-xl font-black text-emerald-700 font-mono mt-0.5">{statsNonScanners.H} Siswa</span>
            </div>
          </div>

          {/* Holiday/Weekend Banner Callout */}
          {selectedDateMeta && (selectedDateMeta.isWk || selectedDateMeta.holidayLabel) && (
            <div className="bg-amber-50/50 border border-amber-200 rounded-2xl p-4 flex gap-3 text-xs text-amber-800 font-semibold items-center select-none">
              <AlertCircle className="w-4.5 h-4.5 text-amber-600 shrink-0" />
              <span>
                Perhatian: Hari terpilih ({selectedDateMeta.indonesianDate}) adalah{" "}
                <strong>{selectedDateMeta.isWk ? "Akhir Pekan (Sabtu/Minggu)" : selectedDateMeta.holidayLabel}</strong>.
              </span>
            </div>
          )}

          {/* Non-Scanners Table Grid */}
          <div className="bg-white rounded-3xl shadow-xs border border-slate-100 overflow-hidden relative">
            <div className="overflow-x-auto min-h-[300px]">
              <table className="min-w-full border-collapse text-xs text-left">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 border-b border-slate-200 select-none text-[10px] font-bold uppercase tracking-wider">
                    <th className="py-3 px-4 text-center w-14">No</th>
                    <th className="py-3 px-4 w-28">NIS</th>
                    <th className="py-3 px-5">Nama Siswa</th>
                    <th className="py-3 px-4 text-center w-28">Kelas</th>
                    <th className="py-3 px-4 text-center w-48">Keterangan Jurnal</th>
                    <th className="py-3 px-4 text-center w-64">Aksi Fast-Update Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-stone-700">
                  {visibleNonScanners.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-20 text-slate-400 font-sans">
                        <CheckCircle className="w-12 h-12 mx-auto text-emerald-500 mb-3" />
                        <p className="font-bold text-slate-600 text-sm">Semua Siswa Terdaftar Sudah scan QR!</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">Seluruh siswa pada kelas terfilter telah berhasil melakukan aktivitas absensi lewat alat pemindai QR Code hari ini.</p>
                      </td>
                    </tr>
                  ) : (
                    visibleNonScanners.map((siswa, idx) => {
                      const stat = getStatusOfNonScanner(siswa.nis);
                      return (
                        <tr key={siswa.nis} className="hover:bg-slate-50/50 transition-colors font-sans">
                          <td className="py-3 px-4 text-center font-bold text-slate-400 font-mono">{startIndex + idx + 1}</td>
                          <td className="py-3 px-4 font-mono font-bold text-slate-800">{siswa.nis}</td>
                          <td className="py-3 px-5 font-bold text-slate-800">{siswa.nama}</td>
                          <td className="py-3 px-4 text-center font-bold text-slate-500">{siswa.kelas}</td>
                          <td className="py-3 px-4 text-center">
                            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[10px] font-black uppercase tracking-wider shadow-2xs ${stat.style}`}>
                              <span className="w-1.5 h-1.5 rounded-full bg-current" />
                              {stat.label} ({stat.code})
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                id={`btn-nonscan-h-${siswa.nis}`}
                                type="button"
                                onClick={() => onUpdateAttendanceStatus(siswa.nis, selectedDateStr, "H")}
                                className={`px-2.5 py-1 text-[10px] font-extrabold rounded-lg border transition-all cursor-pointer ${
                                  stat.code === "H"
                                    ? "bg-emerald-500 text-white border-emerald-600 shadow-sm"
                                    : "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-300"
                                }`}
                                title="Set manual Hadir (H)"
                              >
                                H
                              </button>

                              <button
                                id={`btn-nonscan-s-${siswa.nis}`}
                                type="button"
                                onClick={() => onUpdateAttendanceStatus(siswa.nis, selectedDateStr, "S")}
                                className={`px-2.5 py-1 text-[10px] font-extrabold rounded-lg border transition-all cursor-pointer ${
                                  stat.code === "S"
                                    ? "bg-blue-500 text-white border-blue-600 shadow-sm"
                                    : "bg-white text-slate-600 border-slate-200 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300"
                                }`}
                                title="Set manual Sakit (S)"
                              >
                                S
                              </button>

                              <button
                                id={`btn-nonscan-i-${siswa.nis}`}
                                type="button"
                                onClick={() => onUpdateAttendanceStatus(siswa.nis, selectedDateStr, "I")}
                                className={`px-2.5 py-1 text-[10px] font-extrabold rounded-lg border transition-all cursor-pointer ${
                                  stat.code === "I"
                                    ? "bg-amber-500 text-white border-amber-600 shadow-sm"
                                    : "bg-white text-slate-600 border-slate-200 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-300"
                                }`}
                                title="Set manual Izin (I)"
                              >
                                I
                              </button>

                              <button
                                id={`btn-nonscan-a-${siswa.nis}`}
                                type="button"
                                onClick={() => onUpdateAttendanceStatus(siswa.nis, selectedDateStr, "A")}
                                className={`px-2.5 py-1 text-[10px] font-extrabold rounded-lg border transition-all cursor-pointer ${
                                  stat.code === "A"
                                    ? "bg-rose-500 text-white border-rose-600 shadow-sm"
                                    : "bg-white text-slate-600 border-slate-200 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-300"
                                }`}
                                title="Set manual Alpa / Tanpa Keterangan (A)"
                              >
                                A
                              </button>

                              <div className="w-px h-4 bg-slate-200" />

                              <button
                                id={`btn-nonscan-reset-${siswa.nis}`}
                                type="button"
                                onClick={() => onUpdateAttendanceStatus(siswa.nis, selectedDateStr, "-")}
                                className="px-1.5 py-1 text-[10px] font-black text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-100 transition-all cursor-pointer bg-slate-100"
                                title="Reset / Kosongkan data harian siswa"
                              >
                                Reset
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="bg-slate-50 px-6 py-3.5 border-t border-slate-200 flex flex-col lg:flex-row gap-3 justify-between items-center text-xs font-bold text-slate-500">
              <div className="flex flex-wrap items-center gap-2 font-sans font-semibold text-slate-500">
                <Info className="w-4 h-4 text-indigo-500 shrink-0" />
                <span>
                  {studentsNotScannedQR.length === 0
                    ? "Menampilkan 0 siswa"
                    : `Menampilkan ${startIndex + 1}–${endIndex} dari ${studentsNotScannedQR.length} siswa belum scan QR`}
                </span>
                {selectedDateMeta && (
                  <>
                    <span className="hidden sm:inline text-slate-300">|</span>
                    <span className="font-mono text-slate-600 text-[11px]">{selectedDateMeta.indonesianDate}</span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="manual-page-size" className="text-[11px] font-semibold text-slate-500">
                  Per halaman:
                </label>
                <select
                  id="manual-page-size"
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-700 cursor-pointer"
                >
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={0}>Semua</option>
                </select>

                {pageSize !== 0 && totalPages > 1 && (
                  <div className="flex items-center gap-1 ml-1">
                    <button
                      id="btn-manual-prev-page"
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
                      id="btn-manual-next-page"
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
        </div>
      )}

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
                id="btn-cancel-clear-presensi"
                onClick={() => setShowClearConfirm(false)}
                className="px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                id="btn-confirm-clear-presensi"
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
      {/* REKAP PENGUMUMAN WA MODAL */}
      <RekapWAModal
        isOpen={showRekapWA}
        onClose={() => setShowRekapWA(false)}
        students={students}
        recordMap={recordMap}
        profile={profile}
        selectedDateStr={selectedDateStr}
        selectedDateLabel={selectedDateMeta?.indonesianDate || selectedDateStr}
        initialClassFilter={classFilter}
      />
    </div>
  );
}
