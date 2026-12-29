import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  UserPlus,
  Trash2,
  UserCheck,
  UserX,
  Lock,
  History,
  AlertCircle,
  CheckCircle2,
  Shield,
  Users,
} from "lucide-react";
import { AuthorizedUser, AuditLog, UserRole } from "../types";
import {
  db,
  PRIMARY_ADMIN_EMAIL,
  upsertAuthorizedUser,
  deleteAuthorizedUser,
  isValidEmailFormat,
  normalizeEmail,
  logAuditEvent,
  handleFirestoreError,
  OperationType,
} from "../utils/firebase";
import { collection, onSnapshot, query, orderBy, limit } from "firebase/firestore";

interface AccessControlPanelProps {
  currentRole: UserRole;
  currentUserName: string;
}

export default function AccessControlPanel({
  currentRole,
  currentUserName,
}: AccessControlPanelProps) {
  const [usersList, setUsersList] = useState<AuthorizedUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [loadingLogs, setLoadingLogs] = useState(true);

  // Add user form
  const [emailInput, setEmailInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [roleInput, setRoleInput] = useState<UserRole>("petugas");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState<string | null>(null);

  // Only Admin can subscribe to authorized_users list & audit_logs
  useEffect(() => {
    if (currentRole !== "admin") return;

    const usersQuery = query(collection(db, "authorized_users"), limit(100));
    const unsubUsers = onSnapshot(
      usersQuery,
      (snapshot) => {
        const list: AuthorizedUser[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as AuthorizedUser);
        });
        list.sort((a, b) => {
          if (a.email === PRIMARY_ADMIN_EMAIL) return -1;
          if (b.email === PRIMARY_ADMIN_EMAIL) return 1;
          if (a.role !== b.role) return a.role === "admin" ? -1 : 1;
          return a.email.localeCompare(b.email);
        });
        setUsersList(list);
        setLoadingUsers(false);
      },
      (err) => {
        setLoadingUsers(false);
        try {
          handleFirestoreError(err, OperationType.LIST, "authorized_users");
        } catch (e) {
          console.error(e);
        }
      }
    );

    const logsQuery = query(
      collection(db, "audit_logs"),
      orderBy("timestamp", "desc"),
      limit(50)
    );
    const unsubLogs = onSnapshot(
      logsQuery,
      (snapshot) => {
        const list: AuditLog[] = [];
        snapshot.forEach((docSnap) => {
          list.push({ id: docSnap.id, ...(docSnap.data() as AuditLog) });
        });
        setAuditLogs(list);
        setLoadingLogs(false);
      },
      (err) => {
        setLoadingLogs(false);
        try {
          handleFirestoreError(err, OperationType.LIST, "audit_logs");
        } catch (e) {
          console.error(e);
        }
      }
    );

    return () => {
      unsubUsers();
      unsubLogs();
    };
  }, [currentRole]);

  const showNotice = (type: "success" | "error", text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = normalizeEmail(emailInput);
    const nama = nameInput.trim();

    if (!isValidEmailFormat(email)) {
      showNotice("error", "Masukkan alamat email Google yang valid (contoh: petugas@gmail.com).");
      return;
    }
    if (!nama) {
      showNotice("error", "Nama lengkap / keterangan petugas wajib diisi.");
      return;
    }
    if (email === PRIMARY_ADMIN_EMAIL) {
      showNotice("error", "Email Admin Utama sudah terdaftar secara permanen.");
      return;
    }

    const exists = usersList.some((u) => u.email === email);
    setSubmitting(true);
    try {
      await upsertAuthorizedUser(email, nama, roleInput, true, !exists);
      await logAuditEvent(
        "admin",
        exists ? "UBAH_AKSES_AKUN" : "TAMBAH_AKUN",
        `${exists ? "Memperbarui" : "Mendaftarkan"} ${email} (${nama}) sebagai ${
          roleInput === "admin" ? "Administrator" : "Petugas Piket"
        }.`,
        currentUserName
      );
      setEmailInput("");
      setNameInput("");
      setRoleInput("petugas");
      showNotice(
        "success",
        `Akun ${email} berhasil ${exists ? "diperbarui" : "didaftarkan"} sebagai ${
          roleInput === "admin" ? "Administrator" : "Petugas Piket"
        }.`
      );
    } catch (err: any) {
      showNotice("error", err?.message || "Gagal menyimpan akun Google ke server.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleRole = async (user: AuthorizedUser) => {
    if (user.email === PRIMARY_ADMIN_EMAIL) return;
    const nextRole: UserRole = user.role === "admin" ? "petugas" : "admin";
    try {
      await upsertAuthorizedUser(user.email, user.nama, nextRole, user.active, false);
      await logAuditEvent(
        "admin",
        "UBAH_PERAN",
        `Mengubah peran ${user.email} menjadi ${nextRole === "admin" ? "Administrator" : "Petugas Piket"}.`,
        currentUserName
      );
      showNotice(
        "success",
        `Peran ${user.email} berhasil diubah menjadi ${nextRole === "admin" ? "Administrator" : "Petugas Piket"}.`
      );
    } catch (err: any) {
      showNotice("error", err?.message || "Gagal mengubah peran akun.");
    }
  };

  const handleToggleActive = async (user: AuthorizedUser) => {
    if (user.email === PRIMARY_ADMIN_EMAIL) return;
    const nextActive = !user.active;
    try {
      await upsertAuthorizedUser(user.email, user.nama, user.role, nextActive, false);
      await logAuditEvent(
        "admin",
        nextActive ? "AKTIFKAN_AKUN" : "NONAKTIFKAN_AKUN",
        `${nextActive ? "Mengaktifkan" : "Membekukan"} akses untuk ${user.email}.`,
        currentUserName
      );
      showNotice(
        "success",
        `Akses ${user.email} telah ${nextActive ? "diaktifkan kembali" : "dibekukan"}.`
      );
    } catch (err: any) {
      showNotice("error", err?.message || "Gagal mengubah status akses akun.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteEmail) return;
    const target = confirmDeleteEmail;
    setConfirmDeleteEmail(null);
    try {
      await deleteAuthorizedUser(target);
      await logAuditEvent(
        "admin",
        "HAPUS_AKUN",
        `Menghapus izin akses Google untuk ${target}.`,
        currentUserName
      );
      showNotice("success", `Akses akun ${target} berhasil dicabut permanen.`);
    } catch (err: any) {
      showNotice("error", err?.message || "Gagal menghapus akun.");
    }
  };

  if (currentRole !== "admin") return null;

  return (
    <div className="space-y-6">
      {/* RBAC Account Management Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-md font-bold text-slate-800 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-blue-600" /> Pengawasan Akses Akun Google (RBAC)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Hanya email Google yang terdaftar dan berstatus <strong>Aktif</strong> di bawah ini yang dapat masuk ke SIMANJA.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg self-start sm:self-center">
            <Users className="w-3 h-3" /> {usersList.length} Akun Terdaftar
          </span>
        </div>

        {/* Add Authorized Google Account Form */}
        <form
          onSubmit={handleAddUser}
          className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3"
        >
          <span className="text-[11px] font-extrabold text-slate-700 flex items-center gap-1.5">
            <UserPlus className="w-4 h-4 text-blue-600" /> Daftarkan Akun Google Baru
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase">Email Google</label>
              <input
                id="rbac-email-input"
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="petugas@gmail.com"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase">Nama / Jabatan</label>
              <input
                id="rbac-name-input"
                type="text"
                required
                maxLength={120}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Contoh: Pak Budi (Guru Piket)"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-bold text-slate-500 uppercase">Hak Akses (Peran)</label>
              <select
                id="rbac-role-select"
                value={roleInput}
                onChange={(e) => setRoleInput(e.target.value as UserRole)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                <option value="petugas">Petugas Piket (Dashboard, Scanner, Live Report)</option>
                <option value="admin">Administrator (Akses Penuh Semua Menu)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            <span className="text-[10px] text-slate-500">
              Petugas Piket tidak dapat mengakses Database Siswa, Rekap, Jurnal, Kedisiplinan, Pengaturan, maupun Kartu QR.
            </span>
            <button
              id="btn-rbac-add-user"
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-400 text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {submitting ? "Menyimpan..." : "Simpan Akses Akun"}
            </button>
          </div>
        </form>

        {feedback && (
          <div
            className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border ${
              feedback.type === "success"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-rose-50 text-rose-700 border-rose-200"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Authorized Users Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-2xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 font-extrabold uppercase text-[10px] tracking-wider">Pengguna &amp; Email Google</th>
                <th className="py-2.5 px-3 font-extrabold uppercase text-[10px] tracking-wider">Peran</th>
                <th className="py-2.5 px-3 font-extrabold uppercase text-[10px] tracking-wider">Status</th>
                <th className="py-2.5 px-3 font-extrabold uppercase text-[10px] tracking-wider">Login Terakhir</th>
                <th className="py-2.5 px-3 font-extrabold uppercase text-[10px] tracking-wider text-right">Pengawasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {loadingUsers ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400 font-semibold">
                    Memuat daftar akun terdaftar...
                  </td>
                </tr>
              ) : usersList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400 font-semibold">
                    Belum ada akun tambahan yang didaftarkan.
                  </td>
                </tr>
              ) : (
                usersList.map((u) => {
                  const isPrimary = u.email === PRIMARY_ADMIN_EMAIL;
                  return (
                    <tr key={u.email} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          {u.photoURL ? (
                            <img
                              src={u.photoURL}
                              alt={u.nama}
                              className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 text-[11px] font-bold shrink-0">
                              {u.nama.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <span className="font-bold text-slate-800 block truncate">
                              {u.nama}
                            </span>
                            <span className="font-mono text-[10.5px] text-slate-500 block truncate">
                              {u.email}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {isPrimary ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px] font-black uppercase">
                            <Lock className="w-2.5 h-2.5" /> Admin Utama
                          </span>
                        ) : u.role === "admin" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-black uppercase">
                            <Shield className="w-2.5 h-2.5" /> Admin
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black uppercase">
                            Petugas Piket
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                            u.active
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-rose-50 text-rose-700 border border-rose-200"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              u.active ? "bg-emerald-500" : "bg-rose-500"
                            }`}
                          />
                          {u.active ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-mono text-[10.5px] text-slate-500">
                        {u.lastLoginAt || "-"}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-right">
                        {isPrimary ? (
                          <span className="text-[10px] font-bold text-slate-400">Terproteksi</span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleRole(u)}
                              className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 transition-colors cursor-pointer"
                              title="Ubah peran antara Admin dan Petugas Piket"
                            >
                              {u.role === "admin" ? "Jadikan Piket" : "Jadikan Admin"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                u.active
                                  ? "bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100"
                                  : "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
                              }`}
                              title={u.active ? "Bekukan / Nonaktifkan akun" : "Aktifkan kembali akun"}
                            >
                              {u.active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteEmail(u.email)}
                              className="p-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-100 transition-colors cursor-pointer"
                              title="Cabut akses dan hapus akun"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Log Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-md font-bold text-slate-800 flex items-center gap-2">
              <History className="w-5 h-5 text-indigo-600" /> Log Pengawasan &amp; Jejak Aktivitas
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              50 catatan aktivitas terbaru yang tersimpan permanen dan tidak dapat diubah atau dihapus.
            </p>
          </div>
          <span className="text-[10px] font-mono font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
            Immutable Log
          </span>
        </div>

        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-2xl bg-white">
          {loadingLogs ? (
            <div className="py-8 text-center text-xs text-slate-400 font-semibold">
              Memuat jejak aktivitas...
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400 font-semibold">
              Belum ada aktivitas yang tercatat.
            </div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="p-3 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                        log.actorRole === "admin"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {log.actorRole === "admin" ? "Admin" : "Piket"}
                    </span>
                    <span className="font-bold text-slate-800">{log.actorName}</span>
                    <span className="font-mono text-[10px] text-slate-400 truncate">
                      ({log.actorEmail})
                    </span>
                    <span className="font-mono text-[9.5px] font-bold bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                      {log.action}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-snug">{log.details}</p>
                </div>
                <span className="font-mono text-[10px] text-slate-400 whitespace-nowrap shrink-0">
                  {log.createdAt}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Confirm Delete Modal */}
      {confirmDeleteEmail && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm w-full shadow-2xl border border-slate-100 p-6 space-y-4">
            <h4 className="text-sm font-black text-slate-800">Cabut Akses Akun Google?</h4>
            <p className="text-xs text-slate-600 leading-relaxed">
              Akun <strong className="font-mono text-rose-600">{confirmDeleteEmail}</strong> akan langsung kehilangan akses masuk ke SIMANJA.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteEmail(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Ya, Cabut Akses
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
