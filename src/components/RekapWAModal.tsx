/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useCallback } from "react";
import { Student, AttendanceRecord, SchoolProfile } from "../types";
import { MessageCircle, X, Copy, Check, Download, ExternalLink, AlertTriangle } from "lucide-react";

type WAStatusFilter = "ta" | "all_nonscan" | "sia" | "S" | "I" | "A" | "H";

interface RekapWAModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  recordMap: Map<string, Map<string, AttendanceRecord>>;
  profile: SchoolProfile;
  selectedDateStr: string;
  selectedDateLabel: string;
  initialClassFilter: string;
}

const LONG_MESSAGE_THRESHOLD = 3500;

function formatTimeWIB(date: Date): string {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}.${mm} WIB`;
}

function getHeaderAndIntro(statusFilter: WAStatusFilter, totalCount: number): {
  header: string;
  intro: string;
  emptyText: string;
} {
  switch (statusFilter) {
    case "ta":
      return {
        header: "📢 *NOTIFIKASI PRESENSI SISWA BELUM HADIR*",
        intro: `⚠️ Sebanyak *${totalCount} siswa* belum melakukan absensi QR dan belum ada konfirmasi izin/sakit:`,
        emptyText: "Seluruh siswa sudah melakukan absensi QR atau sudah terkonfirmasi hari ini.",
      };
    case "all_nonscan":
      return {
        header: "📢 *REKAP SISWA BELUM SCAN QR*",
        intro: `⚠️ Sebanyak *${totalCount} siswa* belum melakukan pemindaian QR hari ini:`,
        emptyText: "Seluruh siswa sudah melakukan pemindaian QR hari ini.",
      };
    case "sia":
      return {
        header: "📢 *REKAP KETIDAKHADIRAN (SAKIT / IZIN / ALPA)*",
        intro: `⚠️ Sebanyak *${totalCount} siswa* tercatat Sakit / Izin / Alpa hari ini:`,
        emptyText: "Tidak ada siswa berstatus Sakit, Izin, atau Alpa hari ini.",
      };
    case "S":
      return {
        header: "📢 *REKAP SISWA SAKIT (S)*",
        intro: `⚠️ Sebanyak *${totalCount} siswa* tercatat berstatus *Sakit (S)* hari ini:`,
        emptyText: "Tidak ada siswa berstatus Sakit hari ini.",
      };
    case "I":
      return {
        header: "📢 *REKAP SISWA IZIN (I)*",
        intro: `⚠️ Sebanyak *${totalCount} siswa* tercatat berstatus *Izin (I)* hari ini:`,
        emptyText: "Tidak ada siswa berstatus Izin hari ini.",
      };
    case "A":
      return {
        header: "📢 *REKAP SISWA ALPA / TANPA KETERANGAN (A)*",
        intro: `⚠️ Sebanyak *${totalCount} siswa* tercatat *Alpa / Tanpa Keterangan (A)* hari ini:`,
        emptyText: "Tidak ada siswa berstatus Alpa hari ini.",
      };
    case "H":
      return {
        header: "📢 *REKAP SISWA HADIR MANUAL (H)*",
        intro: `✅ Sebanyak *${totalCount} siswa* telah dicatat *Hadir Manual (H)* hari ini:`,
        emptyText: "Belum ada siswa berstatus Hadir Manual hari ini.",
      };
  }
}

export default function RekapWAModal({
  isOpen,
  onClose,
  students,
  recordMap,
  profile,
  selectedDateStr,
  selectedDateLabel,
  initialClassFilter,
}: RekapWAModalProps) {
  const [classFilter, setClassFilter] = useState<string>(initialClassFilter || "Semua");
  const [statusFilter, setStatusFilter] = useState<WAStatusFilter>("ta");
  const [showNis, setShowNis] = useState<boolean>(true);
  const [includeClosing, setIncludeClosing] = useState<boolean>(true);
  const [draftMessage, setDraftMessage] = useState<string>("");
  const [copiedState, setCopiedState] = useState<"idle" | "copied" | "wa_copied">("idle");

  // Sync initial class filter each time modal opens
  useEffect(() => {
    if (isOpen) {
      setClassFilter(initialClassFilter || "Semua");
      setCopiedState("idle");
    }
  }, [isOpen, initialClassFilter]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  // Build non-scanner list across ALL students for the selected date
  const allNonScannersWithStatus = useMemo(() => {
    if (!isOpen) return [];
    const list: Array<{ student: Student; code: "H" | "S" | "I" | "A" | "TA" }> = [];
    for (let i = 0; i < students.length; i++) {
      const s = students[i];
      const studentMap = recordMap.get(s.nis);
      const rec = studentMap ? studentMap.get(selectedDateStr) : undefined;
      if (rec && !rec.id.startsWith("manual-")) {
        // Already scanned QR code
        continue;
      }
      if (!rec) {
        list.push({ student: s, code: "TA" });
      } else if (rec.keterangan === "H" || rec.keterangan === "S" || rec.keterangan === "I" || rec.keterangan === "A") {
        list.push({ student: s, code: rec.keterangan });
      } else {
        list.push({ student: s, code: "TA" });
      }
    }
    return list;
  }, [isOpen, students, recordMap, selectedDateStr]);

  // Distinct classes list based on all students
  const allClasses = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < students.length; i++) {
      if (students[i].kelas) set.add(students[i].kelas);
    }
    return Array.from(set).sort();
  }, [students]);

  // Filter by status first so class counts stay accurate
  const statusMatched = useMemo(() => {
    return allNonScannersWithStatus.filter(({ code }) => {
      if (statusFilter === "ta") return code === "TA" || code === "A";
      if (statusFilter === "all_nonscan") return true;
      if (statusFilter === "sia") return code === "S" || code === "I" || code === "A" || code === "TA";
      if (statusFilter === "A") return code === "A" || code === "TA";
      return code === statusFilter;
    });
  }, [allNonScannersWithStatus, statusFilter]);

  // Filter by class
  const finalEntries = useMemo(() => {
    return statusMatched
      .filter(({ student }) => classFilter === "Semua" || student.kelas === classFilter)
      .sort((a, b) => {
        const cmpClass = a.student.kelas.localeCompare(b.student.kelas);
        if (cmpClass !== 0) return cmpClass;
        return a.student.nama.localeCompare(b.student.nama);
      });
  }, [statusMatched, classFilter]);

  // Group matched students by class
  const groupedByClass = useMemo(() => {
    const map = new Map<string, Array<{ student: Student; code: "H" | "S" | "I" | "A" | "TA" }>>();
    for (let i = 0; i < finalEntries.length; i++) {
      const entry = finalEntries[i];
      const cls = entry.student.kelas || "Tanpa Kelas";
      let arr = map.get(cls);
      if (!arr) {
        arr = [];
        map.set(cls, arr);
      }
      arr.push(entry);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [finalEntries]);

  // Auto-generate WA announcement text when modal opens or options change
  useEffect(() => {
    if (!isOpen) return;
    const nowTimeStr = formatTimeWIB(new Date());
    const jamMasukLabel = profile.jamMasuk ? `${profile.jamMasuk} WIB` : "07:00 WIB";
    const { header, intro, emptyText } = getHeaderAndIntro(statusFilter, finalEntries.length);

    const lines: string[] = [
      header,
      `🏫 *${profile.namaSekolah}*`,
      `📅 Hari ${selectedDateLabel}`,
      `⏰ Pukul: ${nowTimeStr} (Batas Masuk: ${jamMasukLabel})`,
      "",
    ];

    if (finalEntries.length === 0) {
      lines.push(`✅ ${emptyText}`);
    } else {
      lines.push(intro);
      for (let g = 0; g < groupedByClass.length; g++) {
        const [kelasName, items] = groupedByClass[g];
        lines.push("");
        lines.push(`📌 *Kelas ${kelasName}* (${items.length} siswa):`);
        for (let i = 0; i < items.length; i++) {
          const { student, code } = items[i];
          const nisPart = showNis ? ` (NIS: ${student.nis})` : "";
          const showStatusTag =
            (statusFilter === "all_nonscan" || statusFilter === "sia") && code !== "TA";
          const statusTag = showStatusTag ? ` [${code}]` : "";
          lines.push(`${i + 1}. ${student.nama}${nisPart}${statusTag}`);
        }
      }
    }

    if (includeClosing) {
      lines.push("");
      lines.push(
        "Mohon kepada Wali Kelas / Orang Tua / Wali Murid untuk segera melakukan konfirmasi kehadiran (Sakit/Izin/Hadir) kepada pihak sekolah."
      );
      lines.push("Terima kasih atas perhatian dan kerja samanya. 🙏");
    }

    setDraftMessage(lines.join("\n"));
  }, [
    isOpen,
    profile.namaSekolah,
    profile.jamMasuk,
    selectedDateLabel,
    statusFilter,
    showNis,
    includeClosing,
    finalEntries.length,
    groupedByClass,
  ]);

  const copyToClipboard = useCallback(async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.left = "-9999px";
      textarea.style.top = "-9999px";
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }, []);

  const handleCopyWA = async () => {
    const ok = await copyToClipboard(draftMessage);
    if (ok) {
      setCopiedState("copied");
      setTimeout(() => setCopiedState("idle"), 2200);
    }
  };

  const handleDownloadTxt = () => {
    const classSuffix = classFilter === "Semua" ? "semua-kelas" : `kelas-${classFilter.replace(/\s+/g, "-")}`;
    const blob = new Blob([draftMessage], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rekap-wa-absensi-${selectedDateStr}-${classSuffix}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  const isLongMessage = draftMessage.length > LONG_MESSAGE_THRESHOLD;
  const waHref = isLongMessage
    ? "https://wa.me/"
    : `https://wa.me/?text=${encodeURIComponent(draftMessage)}`;

  return (
    <div
      id="rekap-wa-modal-backdrop"
      className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        id="rekap-wa-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rekap-wa-modal-title"
        className="bg-[#f2fbf6] rounded-3xl max-w-2xl w-full shadow-2xl border border-emerald-200/80 overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 sm:px-6 pt-5 pb-4 border-b border-emerald-200/60">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="rekap-wa-modal-title" className="text-base sm:text-lg font-black text-slate-800 leading-tight truncate">
                Rekap Pengumuman WA
              </h3>
              <p className="text-xs font-semibold text-slate-500 mt-0.5 truncate">
                {selectedDateLabel} • {finalEntries.length.toLocaleString("id-ID")} siswa ({groupedByClass.length} kelas)
              </p>
            </div>
          </div>

          <button
            id="btn-close-rekap-wa"
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-emerald-100/70 transition-colors cursor-pointer shrink-0"
            title="Tutup"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 sm:px-6 py-4 space-y-4 overflow-y-auto flex-1">
          {/* Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="rekap-wa-class-filter" className="text-[11px] font-bold text-slate-600 block">
                Filter Kelas
              </label>
              <select
                id="rekap-wa-class-filter"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                <option value="Semua">Semua Kelas ({allClasses.length})</option>
                {allClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    Kelas {cls}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="rekap-wa-status-filter" className="text-[11px] font-bold text-slate-600 block">
                Status Siswa
              </label>
              <select
                id="rekap-wa-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as WAStatusFilter)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
              >
                <option value="ta">Belum Konfirmasi (TA saja)</option>
                <option value="all_nonscan">Semua Belum Scan QR (TA / S / I / A)</option>
                <option value="sia">Sakit / Izin / Alpa</option>
                <option value="S">Sakit (S)</option>
                <option value="I">Izin (I)</option>
                <option value="A">Alpa (A)</option>
                <option value="H">Hadir Manual (H)</option>
              </select>
            </div>
          </div>

          {/* Checkboxes */}
          <div className="flex flex-wrap items-center gap-5 pt-0.5">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
              <input
                id="rekap-wa-show-nis"
                type="checkbox"
                checked={showNis}
                onChange={(e) => setShowNis(e.target.checked)}
                className="w-4 h-4 rounded accent-blue-600 cursor-pointer"
              />
              <span>Tampilkan NIS</span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer select-none">
              <input
                id="rekap-wa-include-closing"
                type="checkbox"
                checked={includeClosing}
                onChange={(e) => setIncludeClosing(e.target.checked)}
                className="w-4 h-4 rounded accent-blue-600 cursor-pointer"
              />
              <span>Pesan penutup</span>
            </label>
          </div>

          {/* Editable preview */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="rekap-wa-preview-textarea" className="text-[11px] font-bold text-slate-600">
                Pratinjau Pesan (bisa diedit langsung)
              </label>
              <span className="text-[11px] font-mono font-bold text-slate-500 whitespace-nowrap">
                {draftMessage.length.toLocaleString("id-ID")} kar
              </span>
            </div>

            <textarea
              id="rekap-wa-preview-textarea"
              value={draftMessage}
              onChange={(e) => setDraftMessage(e.target.value)}
              rows={10}
              className="w-full p-3.5 bg-white border border-slate-200 rounded-2xl font-mono text-xs leading-relaxed text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-y min-h-[200px] shadow-2xs"
            />
          </div>

          {/* Warning Banner for long messages */}
          {isLongMessage && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-3.5 py-2.5 text-[11px] font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {copiedState === "wa_copied"
                  ? "Pesan lengkap sudah disalin otomatis — silakan tempel (Paste) di WhatsApp."
                  : "Pesan panjang. Gunakan Salin WA atau filter per kelas agar tidak terpotong."}
              </span>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-5 sm:px-6 py-4 bg-white/75 border-t border-emerald-200/60 flex flex-wrap items-center justify-between gap-3">
          <button
            id="btn-rekap-wa-download-txt"
            type="button"
            onClick={handleDownloadTxt}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-extrabold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>.txt</span>
          </button>

          <div className="flex items-center gap-2.5">
            <a
              id="btn-rekap-wa-open-whatsapp"
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                if (isLongMessage) {
                  void copyToClipboard(draftMessage).then((ok) => {
                    if (ok) {
                      setCopiedState("wa_copied");
                      setTimeout(() => setCopiedState("idle"), 3500);
                    }
                  });
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 rounded-xl text-xs font-extrabold transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>

            <button
              id="btn-rekap-wa-copy"
              type="button"
              onClick={handleCopyWA}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold shadow-xs transition-all cursor-pointer"
            >
              {copiedState === "copied" ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>Tersalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Salin WA</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
