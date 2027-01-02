import React, { useState, useEffect } from "react";
import {
  AlertCircle,
  ShieldCheck,
  Landmark,
  ShieldAlert,
  LogOut,
  Lock,
  Camera,
  LayoutDashboard,
  Clock,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { PWAInstallButton } from "./PWAInstallButton";
import { MagneticButton } from "./InteractiveFX";
import { signInWithGoogle, signOutGoogle, User } from "../utils/firebase";

interface LoginScreenProps {
  schoolName: string;
  schoolLogo?: string | null;
  authLoading?: boolean;
  deniedUser?: User | null;
  deniedReason?: "unverified" | "not_registered" | "inactive" | "error" | null;
  onRetrySignOut?: () => void;
}

export default function LoginScreen({
  schoolName,
  schoolLogo,
  authLoading = false,
  deniedUser = null,
  deniedReason = null,
  onRetrySignOut,
}: LoginScreenProps) {
  const [error, setError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [currentSlide, setCurrentSlide] = useState(2);

  // Auto-slide every 4.5 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % 3);
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  const handleGoogleLogin = async () => {
    setError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      const code = String(err?.code || "");
      const currentHost = typeof window !== "undefined" ? window.location.hostname : "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setError("Jendela login Google ditutup sebelum selesai.");
      } else if (code === "auth/popup-blocked") {
        setError("Popup login diblokir oleh peramban. Izinkan popup untuk melanjutkan.");
      } else if (code === "auth/network-request-failed") {
        setError("Koneksi internet bermasalah. Pastikan perangkat terhubung ke internet.");
      } else if (code === "auth/unauthorized-domain") {
        setError(
          `Domain "${currentHost}" belum diizinkan di Firebase Authentication. Tambahkan "${currentHost}" pada menu Authentication → Settings → Authorized domains di Firebase Console.`
        );
      } else if (code === "auth/operation-not-allowed") {
        setError("Login Google belum diaktifkan pada proyek Firebase Anda. Aktifkan provider Google di Firebase Console.");
      } else if (code === "auth/invalid-api-key") {
        setError("Konfigurasi API key Firebase tidak valid atau diblokir untuk domain ini.");
      } else {
        setError(
          code
            ? `Gagal masuk menggunakan akun Google (${code}). Silakan coba kembali.`
            : "Gagal masuk menggunakan akun Google. Silakan coba kembali."
        );
      }
      console.error("Google Sign-In Error:", err);
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOutDenied = async () => {
    setError(null);
    try {
      await signOutGoogle();
      onRetrySignOut?.();
    } catch (err) {
      console.error("Sign out error:", err);
    }
  };

  const getDeniedMessage = () => {
    if (deniedReason === "inactive") {
      return {
        title: "Akun Dinonaktifkan Oleh Admin",
        desc: "Akses akun Google ini sedang dibekukan sementara oleh Administrator sekolah. Silakan hubungi Admin SIMANJA untuk mengaktifkan kembali.",
      };
    }
    if (deniedReason === "unverified") {
      return {
        title: "Email Google Belum Terverifikasi",
        desc: "Sistem hanya menerima akun Google dengan alamat email yang sudah terverifikasi.",
      };
    }
    if (deniedReason === "error") {
      return {
        title: "Gagal Memverifikasi Hak Akses",
        desc: "Terjadi kendala saat memeriksa daftar izin akun di server keamanan. Silakan coba beberapa saat lagi.",
      };
    }
    return {
      title: "Akses Ditolak — Belum Terdaftar",
      desc: "Akun Google Anda belum terdaftar dalam daftar akses resmi SIMANJA. Hubungi Administrator sekolah agar email Anda didaftarkan sebagai Admin atau Petugas Piket.",
    };
  };

  const deniedInfo = getDeniedMessage();

  return (
    <div
      className="min-h-screen bg-[#090604] flex items-center justify-center p-4 sm:p-6 md:p-[2cm] select-none font-sans relative overflow-hidden"
      style={{
        backgroundImage: "url(/assets/aistudio/image_4db71a92.png)",
        backgroundRepeat: "repeat",
        backgroundSize: "420px auto",
        backgroundPosition: "top left",
        backgroundAttachment: "fixed",
      }}
    >
      <div className="fixed inset-0 bg-black/20 pointer-events-none z-0" />
      <div className="w-full rounded-3xl md:rounded-[28px] shadow-[0_24px_64px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.42)] border border-white/35 flex flex-col md:flex-row overflow-hidden relative z-10 md:min-h-[calc(100vh-4cm)]">
        {/* Subtle top-left specular glass sheen */}
        <div className="pointer-events-none absolute inset-0 z-50 rounded-3xl md:rounded-[28px] bg-gradient-to-br from-white/22 via-transparent to-white/6 ring-1 ring-inset ring-white/30" />

        {/* LEFT PANEL: Strict Google Authentication (Light Frosted Glass) */}
        <div className="w-full md:w-[48%] p-6 md:p-8 lg:p-9 flex flex-col justify-between bg-white/72 backdrop-blur-lg border-b md:border-b-0 md:border-r border-white/35 shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] relative z-10">
          {/* Top Row */}
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              {schoolLogo ? (
                <img
                  src={schoolLogo}
                  alt="Logo Sekolah"
                  className="w-9 h-9 rounded-xl object-contain bg-slate-50 p-1 border border-slate-200 shadow-xs shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white font-extrabold shadow-md shadow-blue-500/10 shrink-0">
                  <Landmark className="w-5 h-5 text-white" />
                </div>
              )}
              <div>
                <span className="text-xs font-black text-slate-800 tracking-wider uppercase font-mono block">
                  SIMANJA
                </span>
                <span className="text-[9px] font-black text-slate-500 block -mt-0.5 tracking-tight line-clamp-1">
                  {schoolName}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <PWAInstallButton variant="compact" />
              <div className="flex items-center gap-1.5 bg-blue-50/80 backdrop-blur-sm border border-blue-200/80 px-2.5 py-1 rounded-full shrink-0 shadow-2xs">
                <Lock className="w-2.5 h-2.5 text-blue-700" />
                <span className="text-[8px] font-black text-blue-800 font-mono tracking-wider uppercase">
                  Akses Ketat
                </span>
              </div>
            </div>
          </div>

          {/* Center Panel */}
          <div className="my-auto py-6 max-w-sm mx-auto w-full">
            {deniedUser ? (
              /* ACCESS DENIED VIEW */
              <div className="space-y-4">
                <div className="bg-rose-50/85 backdrop-blur-md border border-rose-200/80 rounded-2xl p-5 space-y-3 text-center">
                  <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center border border-rose-200">
                    <ShieldAlert className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-sm font-black text-rose-900 tracking-tight">
                      {deniedInfo.title}
                    </h2>
                    <p className="text-[11px] font-medium text-rose-700 leading-relaxed">
                      {deniedInfo.desc}
                    </p>
                  </div>

                  {/* Signed-in account card */}
                  <div className="flex items-center gap-3 bg-white p-3 rounded-xl border border-rose-150 text-left">
                    {deniedUser.photoURL ? (
                      <img
                        src={deniedUser.photoURL}
                        alt={deniedUser.displayName || "Pengguna"}
                        className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-slate-200 flex items-center justify-center text-slate-600 text-xs font-bold shrink-0">
                        {(deniedUser.email || "?").charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="overflow-hidden">
                      <span className="text-xs font-bold text-slate-800 block truncate">
                        {deniedUser.displayName || "Akun Google"}
                      </span>
                      <span className="text-[10.5px] font-mono text-slate-500 block truncate">
                        {deniedUser.email}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  id="btn-denied-signout"
                  type="button"
                  onClick={handleSignOutDenied}
                  className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-extrabold shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" /> Keluar &amp; Ganti Akun Google
                </button>
              </div>
            ) : (
              /* STANDARD GOOGLE SIGN-IN VIEW */
              <div className="space-y-5">
                <div className="space-y-1.5">
                  <h1 className="text-[17px] md:text-[18px] font-black text-slate-900 tracking-tight font-sans leading-snug">
                    Selamat Datang di SIMANJA, Sistem Informasi Absen Digital {schoolName}
                  </h1>
                  <p className="text-[11.5px] font-semibold text-slate-700 leading-relaxed">
                    Untuk menjaga keamanan pangkalan data sekolah, login hanya diizinkan melalui Akun Google resmi yang telah terdaftar.
                  </p>
                </div>

                {error && (
                  <div className="bg-rose-50/85 backdrop-blur-sm border border-rose-200/80 text-rose-700 px-3.5 py-2.5 rounded-xl text-xs font-bold leading-normal flex gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <MagneticButton
                  id="btn-google-login"
                  type="button"
                  strength={0.24}
                  disabled={signingIn || authLoading}
                  onClick={handleGoogleLogin}
                  className="w-full py-3 px-4 bg-white/85 hover:bg-white backdrop-blur-md disabled:opacity-60 disabled:cursor-not-allowed text-slate-900 border-2 border-white/80 hover:border-blue-500 rounded-2xl text-xs font-extrabold shadow-[0_8px_24px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.9)] hover:shadow-[0_14px_30px_rgba(37,99,235,0.22),inset_0_1px_0_rgba(255,255,255,1)] transition-[background-color,border-color,box-shadow] duration-200 cursor-pointer flex items-center justify-center gap-3"
                >
                  {signingIn || authLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                      <span>
                        {authLoading ? "Memverifikasi Hak Akses Akun..." : "Menghubungkan ke Google..."}
                      </span>
                    </>
                  ) : (
                    <>
                      <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                        />
                        <path
                          fill="#34A853"
                          d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                        />
                      </svg>
                      <span>Masuk dengan Akun Google</span>
                    </>
                  )}
                </MagneticButton>

                {/* Role Access Matrix Info */}
                <div className="bg-white/50 backdrop-blur-md border border-white/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] rounded-2xl p-4 space-y-3">
                  <div className="flex items-center gap-2 text-[10px] font-black text-slate-700 uppercase tracking-widest">
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                    <span>Tingkatan Hak Akses (RBAC)</span>
                  </div>

                  <div className="space-y-2">
                    <div className="bg-white/75 backdrop-blur-sm border border-blue-200/70 rounded-xl p-2.5 flex items-start gap-2.5 shadow-2xs">
                      <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                      <div>
                        <span className="text-[11px] font-black text-slate-900 block">
                          Administrator
                        </span>
                        <span className="text-[10px] text-slate-600 leading-tight block">
                          Hak akses penuh seluruh menu, pengelolaan data siswa, pengaturan, &amp; pengawasan akun.
                        </span>
                      </div>
                    </div>

                    <div className="bg-white/75 backdrop-blur-sm border border-emerald-200/70 rounded-xl p-2.5 flex items-start gap-2.5 shadow-2xs">
                      <div className="flex items-center gap-0.5 text-emerald-600 shrink-0 mt-0.5">
                        <LayoutDashboard className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="text-[11px] font-black text-slate-900 block">
                          Petugas Piket
                        </span>
                        <span className="text-[10px] text-slate-600 leading-tight block">
                          Akses terbatas hanya untuk <strong>Dashboard</strong>, <strong>Scanner Kamera</strong>, dan <strong>Live Report</strong>.
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2 text-[10px] text-slate-700 font-medium px-1 leading-relaxed">
                  <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                  <span>
                    Setiap percobaan masuk, aktivitas pemindaian, dan perubahan data diawasi serta dicatat secara otomatis pada Log Pengawasan Admin.
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-900/10 flex items-center justify-between text-[10px] text-slate-600 font-semibold">
            <span>Otentikasi Google Terverifikasi</span>
            <span className="font-mono uppercase">SSL / Zero-Trust</span>
          </div>
        </div>

        {/* RIGHT PANEL: Interactive Slideshow */}
        <div className="hidden md:block w-[52%] relative overflow-hidden self-stretch">
          {/* SLIDE 0 */}
          <div
            className={`absolute inset-0 transition-all duration-1000 ease-in-out flex flex-col justify-between p-8 lg:p-10 pb-16 text-white overflow-hidden backdrop-blur-lg ${
              currentSlide === 0
                ? "opacity-100 translate-x-0 scale-100 z-20"
                : "opacity-0 translate-x-20 scale-95 z-10 pointer-events-none"
            }`}
            style={{ backgroundColor: "rgba(18, 25, 42, 0.68)" }}
          >
            <div className="absolute top-10 right-10 w-48 h-48 bg-rose-500 rounded-full mix-blend-screen filter opacity-65 animate-pulse" />
            <div className="absolute top-1/3 left-10 w-24 h-48 bg-amber-600 rounded-r-full rotate-45 opacity-55" />
            <div className="absolute -bottom-10 right-1/4 w-52 h-52 bg-slate-800/75 rounded-full" />
            <div className="absolute bottom-1/4 right-10 w-20 h-20 bg-rose-600 rounded-l-full opacity-80" />

            <div className="relative z-30 flex items-center justify-between">
              <span className="text-[10px] bg-white/15 backdrop-blur-md border border-white/25 px-2.5 py-1 rounded-full font-bold tracking-wider font-mono">
                Pengawasan Ketat
              </span>
              <span className="text-[10px] text-slate-200 font-bold">Slide 1 dari 3</span>
            </div>

            <div className="relative z-30 mx-auto my-auto w-full max-w-[340px]">
              <div className="bg-white/10 backdrop-blur-xl rounded-2xl p-2 shadow-[0_20px_50px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] border border-white/25">
                <div className="bg-slate-950/75 rounded-lg aspect-[16/10] overflow-hidden p-3 flex flex-col justify-between border border-white/10">
                  <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    </div>
                    <span className="text-[8px] text-slate-500 font-mono">rbac-audit-trail</span>
                  </div>
                  <div className="space-y-1.5 py-1.5">
                    <div className="bg-slate-800/60 p-1.5 rounded border border-white/5 flex justify-between items-center text-[8px]">
                      <span className="text-slate-200 font-bold">Admin Sekolah</span>
                      <span className="text-blue-300 bg-blue-500/20 px-1.5 py-0.5 rounded font-black uppercase">
                        Akses Penuh
                      </span>
                    </div>
                    <div className="bg-slate-800/60 p-1.5 rounded border border-white/5 flex justify-between items-center text-[8px]">
                      <span className="text-slate-200 font-bold">Petugas Piket</span>
                      <span className="text-emerald-300 bg-emerald-500/20 px-1.5 py-0.5 rounded font-black uppercase">
                        3 Menu
                      </span>
                    </div>
                    <div className="flex justify-center gap-2 pt-1 text-[7px] text-slate-400">
                      <span className="inline-flex items-center gap-1"><LayoutDashboard className="w-2.5 h-2.5" /> Dashboard</span>
                      <span className="inline-flex items-center gap-1"><Camera className="w-2.5 h-2.5" /> Scanner</span>
                      <span className="inline-flex items-center gap-1"><Clock className="w-2.5 h-2.5" /> Live Report</span>
                    </div>
                  </div>
                  <div className="text-[7px] text-slate-500 text-center uppercase tracking-widest font-mono">
                    Proteksi Server Firestore Rules
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-30 space-y-1 text-left">
              <h3 className="text-base lg:text-lg font-extrabold tracking-tight">
                Kontrol Akses Berbasis Peran
              </h3>
              <p className="text-[11px] lg:text-xs text-slate-300/90 leading-relaxed font-semibold">
                Hanya email Google terdaftar yang dapat masuk. Administrator memiliki kendali penuh, sedangkan Petugas Piket hanya dapat mengakses Dashboard, Scanner, dan Live Report.
              </p>
            </div>
          </div>

          {/* SLIDE 1 */}
          <div
            className={`absolute inset-0 transition-all duration-1000 ease-in-out flex flex-col justify-between p-8 lg:p-10 pb-16 text-white overflow-hidden backdrop-blur-lg ${
              currentSlide === 1
                ? "opacity-100 translate-x-0 scale-100 z-20"
                : "opacity-0 translate-x-20 scale-95 z-10 pointer-events-none"
            }`}
            style={{ backgroundColor: "rgba(15, 118, 110, 0.68)" }}
          >
            <div className="absolute top-1/4 right-1/4 w-36 h-36 bg-amber-500 rounded-full opacity-60 animate-bounce" />
            <div className="absolute -top-12 left-10 w-44 h-44 bg-cyan-500/45 rounded-full" />
            <div className="absolute bottom-10 right-10 w-28 h-56 bg-orange-500/55 rounded-l-full rotate-12" />

            <div className="relative z-30 flex items-center justify-between">
              <span className="text-[10px] bg-white/15 backdrop-blur-md border border-white/25 px-2.5 py-1 rounded-full font-bold tracking-wider font-mono">
                Sinkronisasi
              </span>
              <span className="text-[10px] text-slate-100 font-bold">Slide 2 dari 3</span>
            </div>

            <div className="relative z-30 mx-auto my-auto w-full max-w-[340px]">
              <div className="bg-white/10 backdrop-blur-xl rounded-2xl p-2 shadow-[0_20px_50px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] border border-white/25">
                <div className="bg-slate-950/75 rounded-lg aspect-[16/10] overflow-hidden p-2.5 flex flex-col justify-between border border-white/10">
                  <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    </div>
                    <span className="text-[8px] text-slate-500 font-mono">firestore-cloud-db</span>
                  </div>
                  <div className="flex-1 py-1.5 flex flex-col justify-center space-y-1.5">
                    <div className="bg-blue-950/60 rounded border border-blue-500/30 p-1.5 flex items-center gap-2">
                      <div className="w-5 h-5 rounded bg-blue-600 flex items-center justify-center text-[10px] font-black text-white">
                        ☁
                      </div>
                      <div>
                        <span className="text-[8px] text-blue-300 font-black block">
                          Cloud Firestore Active
                        </span>
                        <span className="text-[6.5px] text-slate-400 block -mt-0.5">
                          Tersinkronisasi real-time antar perangkat petugas
                        </span>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1 text-[6px] font-mono text-center">
                      <div className="bg-slate-800 p-1 rounded text-slate-300 border border-white/5">
                        NIS &amp; Nama
                      </div>
                      <div className="bg-slate-800 p-1 rounded text-slate-300 border border-white/5">
                        Kelas Siswa
                      </div>
                      <div className="bg-slate-800 p-1 rounded text-slate-300 border border-white/5">
                        Audit Log
                      </div>
                    </div>
                  </div>
                  <div className="text-[7px] text-slate-500 text-center uppercase tracking-widest font-mono">
                    Cloud Database Terpusat
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-30 space-y-1 text-left">
              <h3 className="text-base lg:text-lg font-extrabold tracking-tight">
                Sinkronisasi Cloud Firestore
              </h3>
              <p className="text-[11px] lg:text-xs text-slate-200/90 leading-relaxed font-semibold">
                Setiap data kehadiran, perubahan data siswa, dan log aktivitas tersimpan secara real-time di Cloud Database Firestore yang terproteksi penuh.
              </p>
            </div>
          </div>

          {/* SLIDE 2 */}
          <div
            className={`absolute inset-0 transition-all duration-1000 ease-in-out flex flex-col justify-between p-8 lg:p-10 pb-16 text-white overflow-hidden backdrop-blur-lg ${
              currentSlide === 2
                ? "opacity-100 translate-x-0 scale-100 z-20"
                : "opacity-0 translate-x-20 scale-95 z-10 pointer-events-none"
            }`}
            style={{ backgroundColor: "rgba(29, 78, 216, 0.68)" }}
          >
            <div className="absolute top-10 left-10 w-32 h-32 bg-amber-400 rounded-full opacity-55" />
            <div className="absolute bottom-1/4 right-1/4 w-40 h-40 bg-pink-500 rounded-full animate-pulse opacity-70" />
            <div className="absolute -bottom-10 -right-10 w-60 h-60 bg-emerald-600/80 rounded-full" />

            <div className="relative z-30 flex items-center justify-between">
              <span className="text-[10px] bg-white/15 backdrop-blur-md border border-white/25 px-2.5 py-1 rounded-full font-bold tracking-wider font-mono">
                Pemindai QR
              </span>
              <span className="text-[10px] text-slate-100 font-bold">Slide 3 dari 3</span>
            </div>

            <div className="relative z-30 mx-auto my-auto w-full max-w-[340px]">
              <div className="bg-white/10 backdrop-blur-xl rounded-2xl p-2 shadow-[0_20px_50px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] border border-white/25">
                <div className="bg-slate-950/75 rounded-lg aspect-[16/10] overflow-hidden p-2.5 flex flex-col justify-between border border-white/10">
                  <div className="flex items-center justify-between border-b border-white/5 pb-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    </div>
                    <span className="text-[8px] text-slate-500 font-mono">webcam-scan-portal</span>
                  </div>
                  <div className="flex-1 py-1 flex items-center justify-center relative">
                    <div className="w-32 h-18 bg-slate-900 border border-blue-500/40 rounded-md relative overflow-hidden flex flex-col justify-center items-center">
                      <div className="absolute left-0 right-0 h-0.5 bg-emerald-400 shadow-[0_0_12px_#34d399] top-1/2 animate-bounce"></div>
                      <Camera className="w-5 h-5 text-slate-300" />
                      <span className="text-[6.5px] font-bold text-emerald-400 uppercase tracking-widest mt-1 font-mono">
                        Kamera Siap Mendeteksi
                      </span>
                    </div>
                  </div>
                  <div className="text-[7px] text-slate-500 text-center uppercase tracking-widest font-mono">
                    Lensa Kamera Absensi
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-30 space-y-1 text-left">
              <h3 className="text-base lg:text-lg font-extrabold tracking-tight">
                Scan Kartu QR Mandiri Siswa
              </h3>
              <p className="text-[11px] lg:text-xs text-slate-200/90 leading-relaxed font-semibold">
                Dukungan scan barcode dua arah via kamera perangkat atau mesin pemindai USB eksternal dengan notifikasi suara Bahasa Indonesia.
              </p>
            </div>
          </div>

          {/* Slide indicators */}
          <div className="absolute bottom-6 left-8 right-8 lg:left-10 lg:right-10 z-40 flex items-center justify-between">
            <div className="flex items-center gap-2">
              {[0, 1, 2].map((idx) => (
                <button
                  id={`btn-slide-dot-${idx}`}
                  key={idx}
                  onClick={() => setCurrentSlide(idx)}
                  className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                    currentSlide === idx ? "w-7 bg-white" : "w-2 bg-white/40 hover:bg-white/70"
                  }`}
                  title={`Tampilkan slide ${idx + 1}`}
                />
              ))}
            </div>

            <span className="text-[9px] font-black text-white/85 tracking-widest uppercase font-mono bg-white/15 backdrop-blur-md border border-white/20 px-2 py-0.5 rounded">
              SISTEM AMAN (SSL)
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
