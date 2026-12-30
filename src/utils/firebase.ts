import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User
} from "firebase/auth";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  getDocs,
  serverTimestamp,
  query,
  limit
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
import { Student, AttendanceRecord, SchoolProfile, AuthorizedUser, UserRole } from "../types";

// Primary bootstrapped Admin email (strictly matched with firestore.rules)
export const PRIMARY_ADMIN_EMAIL = "andriantowarsito80@gmail.com";

// Initialize Firebase App
const app = initializeApp(firebaseConfig);

// Initialize Firestore using specific Database ID
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

// Initialize Firebase Auth (Google Sign-In ONLY)
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: "select_account"
});

export const signInWithGoogle = async () => {
  return signInWithPopup(auth, googleProvider);
};

export const signOutGoogle = async () => {
  return signOut(auth);
};

export { onAuthStateChanged };
export type { User };

// Test connection on boot to satisfy integration validation
async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.warn("Firebase client is currently offline.");
    }
  }
}
testConnection();

// ---------------------------------------------------------
// STRUCTURED ERROR HANDLING
// ---------------------------------------------------------

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };

  const isQuota = (err: unknown): boolean => {
    if (!err) return false;
    const msg = String((err as { message?: string }).message || err).toLowerCase();
    const code = String((err as { code?: string }).code || "").toLowerCase();
    return (
      msg.includes("quota exceeded") ||
      msg.includes("resource_exhausted") ||
      msg.includes("resource-exhausted") ||
      code.includes("resource-exhausted")
    );
  };

  if (isQuota(error) || isQuota(errInfo.error)) {
    console.warn("Firestore Warning (Quota Exceeded - Safe Local Fallback): ", JSON.stringify(errInfo));
  } else {
    console.error("Firestore Error: ", JSON.stringify(errInfo));
  }
  throw new Error(JSON.stringify(errInfo));
}

// ---------------------------------------------------------
// DEFENSIVE PAYLOAD SANITIZERS (match firebase-blueprint.json)
// ---------------------------------------------------------

const normalizeTimestampNow = (): string => {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  const sec = String(d.getSeconds()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${hh}:${min}:${sec}`;
};

export const normalizeEmail = (email: string): string => email.trim().toLowerCase();

export const isValidEmailFormat = (email: string): boolean => {
  return /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(normalizeEmail(email));
};

const sanitizeStudent = (s: Student): Student => ({
  nis: String(s.nis || "").trim().slice(0, 40),
  nama: String(s.nama || "").trim().slice(0, 120),
  kelas: String(s.kelas || "").trim().slice(0, 40),
});

const sanitizeRecord = (r: AttendanceRecord): AttendanceRecord => ({
  id: String(r.id || "").trim().slice(0, 80),
  nis: String(r.nis || "").trim().slice(0, 40),
  nama: String(r.nama || "").trim().slice(0, 120),
  kelas: String(r.kelas || "").trim().slice(0, 40),
  waktuAbsensi: String(r.waktuAbsensi || "").trim().slice(0, 32),
  keterangan: r.keterangan,
  menitTerlambat: Math.max(0, Math.min(1440, Number(r.menitTerlambat) || 0)),
});

const sanitizeProfile = (p: SchoolProfile): SchoolProfile => {
  const cleaned: SchoolProfile = {
    namaSekolah: String(p.namaSekolah || "SMA Negeri 1 Majalaya Kabupaten Karawang").trim().slice(0, 160),
    npsn: String(p.npsn || "69915810").trim().slice(0, 30),
    status: String(p.status || "Negeri").trim().slice(0, 30),
    namaKepalaSekolah: String(p.namaKepalaSekolah || "-").trim().slice(0, 160),
    semester: p.semester === "Ganjil" ? "Ganjil" : "Genap",
    tahunPelajaran: String(p.tahunPelajaran || "2025/2026").trim().slice(0, 20),
    jamMasuk: /^\d{2}:\d{2}$/.test(String(p.jamMasuk || "")) ? String(p.jamMasuk) : "07:00",
    holidayRanges: Array.isArray(p.holidayRanges) ? p.holidayRanges.slice(0, 100) : [],
  };
  if (typeof p.nipKepalaSekolah === "string") cleaned.nipKepalaSekolah = p.nipKepalaSekolah.trim().slice(0, 60);
  if (typeof p.logo === "string" && p.logo.length <= 600000) cleaned.logo = p.logo;
  if (typeof p.background === "string" && p.background.length <= 600000) cleaned.background = p.background;
  if (typeof p.googleSheetsUrl === "string" && p.googleSheetsUrl.length <= 500) cleaned.googleSheetsUrl = p.googleSheetsUrl;
  if (typeof p.googleAppsScriptUrl === "string" && p.googleAppsScriptUrl.length <= 500) cleaned.googleAppsScriptUrl = p.googleAppsScriptUrl;
  return cleaned;
};

// ---------------------------------------------------------
// 0. RBAC / AUTHORIZED USERS & AUDIT LOG HELPERS
// ---------------------------------------------------------

export interface ResolvedAuthAccess {
  authorized: boolean;
  role: UserRole | null;
  profile: AuthorizedUser | null;
  reason?: "unverified" | "not_registered" | "inactive" | "error";
}

export const resolveUserAccess = async (user: User): Promise<ResolvedAuthAccess> => {
  if (!user.email || !user.emailVerified) {
    return { authorized: false, role: null, profile: null, reason: "unverified" };
  }

  const emailKey = normalizeEmail(user.email);
  const nowStr = normalizeTimestampNow();

  // Primary admin is always authorized even before document exists
  if (emailKey === PRIMARY_ADMIN_EMAIL) {
    const docRef = doc(db, "authorized_users", emailKey);
    try {
      const snap = await getDoc(docRef);
      const displayName = (user.displayName || "Admin Utama SIMANJA").slice(0, 120);
      const photo = (user.photoURL || "").slice(0, 500);
      if (!snap.exists()) {
        const entry: AuthorizedUser = {
          email: emailKey,
          nama: displayName,
          role: "admin",
          active: true,
          addedBy: emailKey,
          createdAt: nowStr,
          updatedAt: nowStr,
          lastLoginAt: nowStr,
          ...(photo ? { photoURL: photo } : {}),
        };
        await setDoc(docRef, entry);
        return { authorized: true, role: "admin", profile: entry };
      } else {
        const existingData = snap.data() as AuthorizedUser;
        await updateDoc(docRef, {
          lastLoginAt: nowStr,
          ...(photo ? { photoURL: photo } : {}),
        }).catch(() => {});
        return {
          authorized: true,
          role: "admin",
          profile: { ...existingData, lastLoginAt: nowStr, ...(photo ? { photoURL: photo } : {}) },
        };
      }
    } catch (err) {
      console.warn("Tidak dapat menyinkronkan profil Admin Utama, melanjutkan dengan hak Admin:", err);
      return {
        authorized: true,
        role: "admin",
        profile: {
          email: emailKey,
          nama: user.displayName || "Admin Utama SIMANJA",
          role: "admin",
          active: true,
          photoURL: user.photoURL || undefined,
        },
      };
    }
  }

  // Strictly look up non-primary Google accounts in /authorized_users/{emailKey}
  try {
    const docRef = doc(db, "authorized_users", emailKey);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      return { authorized: false, role: null, profile: null, reason: "not_registered" };
    }
    const data = snap.data() as AuthorizedUser;
    if (!data.active) {
      return { authorized: false, role: null, profile: data, reason: "inactive" };
    }
    if (data.role !== "admin" && data.role !== "petugas") {
      return { authorized: false, role: null, profile: data, reason: "not_registered" };
    }

    const photo = (user.photoURL || "").slice(0, 500);
    await updateDoc(docRef, {
      lastLoginAt: nowStr,
      ...(photo ? { photoURL: photo } : {}),
    }).catch(() => {});

    return {
      authorized: true,
      role: data.role,
      profile: {
        ...data,
        lastLoginAt: nowStr,
        ...(photo ? { photoURL: photo } : {}),
      },
    };
  } catch (err) {
    console.error("Gagal memverifikasi otorisasi akun Google:", err);
    return { authorized: false, role: null, profile: null, reason: "error" };
  }
};

export const upsertAuthorizedUser = async (
  email: string,
  nama: string,
  role: UserRole,
  active: boolean,
  isNew: boolean
) => {
  const emailKey = normalizeEmail(email);
  if (!isValidEmailFormat(emailKey)) {
    throw new Error("Format email Google tidak valid.");
  }
  const nowStr = normalizeTimestampNow();
  const actorEmail = normalizeEmail(auth.currentUser?.email || PRIMARY_ADMIN_EMAIL).slice(0, 160);
  const docRef = doc(db, "authorized_users", emailKey);

  try {
    if (isNew) {
      const payload: AuthorizedUser = {
        email: emailKey,
        nama: nama.trim().slice(0, 120),
        role,
        active,
        addedBy: actorEmail,
        createdAt: nowStr,
        updatedAt: nowStr,
      };
      await setDoc(docRef, payload);
    } else {
      await updateDoc(docRef, {
        nama: nama.trim().slice(0, 120),
        role,
        active,
        updatedAt: nowStr,
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `authorized_users/${emailKey}`);
  }
};

export const deleteAuthorizedUser = async (email: string) => {
  const emailKey = normalizeEmail(email);
  if (emailKey === PRIMARY_ADMIN_EMAIL) {
    throw new Error("Akun Admin Utama tidak dapat dihapus.");
  }
  try {
    await deleteDoc(doc(db, "authorized_users", emailKey));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `authorized_users/${emailKey}`);
  }
};

export const logAuditEvent = async (
  role: UserRole,
  action: string,
  details: string,
  displayName?: string
) => {
  const user = auth.currentUser;
  if (!user || !user.email || !user.emailVerified) return;

  const emailKey = normalizeEmail(user.email);
  const logId = `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const payload = {
    actorUid: user.uid.slice(0, 128),
    actorEmail: emailKey.slice(0, 160),
    actorName: (displayName || user.displayName || emailKey).trim().slice(0, 120),
    actorRole: role,
    action: action.trim().slice(0, 80),
    details: details.trim().slice(0, 400),
    createdAt: normalizeTimestampNow(),
    timestamp: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, "audit_logs", logId), payload);
  } catch (err) {
    // Do not interrupt user UX if audit write fails, but log warning clearly
    console.warn("Gagal mencatat audit log:", err);
  }
};

// ---------------------------------------------------------
// 1. Students Sync Helpers (Admin write only)
// ---------------------------------------------------------
export const syncStudentToFirestore = async (student: Student) => {
  const clean = sanitizeStudent(student);
  try {
    await setDoc(doc(db, "students", clean.nis), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `students/${clean.nis}`);
  }
};

export const deleteStudentFromFirestore = async (nis: string) => {
  try {
    await deleteDoc(doc(db, "students", nis));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `students/${nis}`);
  }
};

export const syncBulkStudentsToFirestore = async (studentsList: Student[]) => {
  try {
    let batch = writeBatch(db);
    let count = 0;
    for (const student of studentsList) {
      const clean = sanitizeStudent(student);
      const docRef = doc(db, "students", clean.nis);
      batch.set(docRef, clean);
      count++;
      if (count === 500) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    if (count > 0) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, "students");
  }
};

export const deleteSpecificStudentsFromFirestore = async (studentsList: Student[]) => {
  try {
    let batch = writeBatch(db);
    let count = 0;
    for (const student of studentsList) {
      const docRef = doc(db, "students", student.nis);
      batch.delete(docRef);
      count++;
      if (count === 500) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    if (count > 0) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, "students");
  }
};

export const clearAllStudentsFromFirestore = async () => {
  try {
    const snapshot = await getDocs(query(collection(db, "students"), limit(2000)));
    let batch = writeBatch(db);
    let count = 0;
    for (const d of snapshot.docs) {
      batch.delete(d.ref);
      count++;
      if (count === 500) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    if (count > 0) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, "students");
  }
};

// ---------------------------------------------------------
// 2. Attendance Records Sync Helpers
// ---------------------------------------------------------
export const syncRecordToFirestore = async (record: AttendanceRecord) => {
  const clean = sanitizeRecord(record);
  try {
    await setDoc(doc(db, "records", clean.id), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `records/${clean.id}`);
  }
};

export const syncBulkRecordsToFirestore = async (recordsList: AttendanceRecord[]) => {
  try {
    let batch = writeBatch(db);
    let count = 0;
    for (const record of recordsList) {
      const clean = sanitizeRecord(record);
      const docRef = doc(db, "records", clean.id);
      batch.set(docRef, clean);
      count++;
      if (count === 500) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    if (count > 0) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, "records");
  }
};

export const deleteRecordFromFirestore = async (recordId: string) => {
  try {
    await deleteDoc(doc(db, "records", recordId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `records/${recordId}`);
  }
};

export const deleteSpecificRecordsFromFirestore = async (recordsList: AttendanceRecord[]) => {
  try {
    let batch = writeBatch(db);
    let count = 0;
    for (const record of recordsList) {
      const docRef = doc(db, "records", record.id);
      batch.delete(docRef);
      count++;
      if (count === 500) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    if (count > 0) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, "records");
  }
};

export const deleteRecordsByDateFromFirestore = async (dateStr: string) => {
  try {
    const snapshot = await getDocs(query(collection(db, "records"), limit(5000)));
    let batch = writeBatch(db);
    let count = 0;
    for (const d of snapshot.docs) {
      const data = d.data() as AttendanceRecord;
      if (data && data.waktuAbsensi && data.waktuAbsensi.startsWith(dateStr)) {
        batch.delete(d.ref);
        count++;
        if (count === 500) {
          await batch.commit();
          batch = writeBatch(db);
          count = 0;
        }
      }
    }
    if (count > 0) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, "records");
  }
};

export const clearAllRecordsFromFirestore = async () => {
  try {
    const snapshot = await getDocs(query(collection(db, "records"), limit(5000)));
    let batch = writeBatch(db);
    let count = 0;
    for (const d of snapshot.docs) {
      batch.delete(d.ref);
      count++;
      if (count === 500) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    if (count > 0) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, "records");
  }
};

// ---------------------------------------------------------
// 3. School Profile Sync Helper (Admin write only)
// ---------------------------------------------------------
export const syncSchoolProfileToFirestore = async (profile: SchoolProfile) => {
  const clean = sanitizeProfile(profile);
  try {
    await setDoc(doc(db, "school", "config"), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, "school/config");
  }
};

export const isStudentsCollectionEmpty = async (): Promise<boolean> => {
  try {
    const snapshot = await getDocs(query(collection(db, "students"), limit(1)));
    return snapshot.empty;
  } catch (err) {
    console.error("Gagal memeriksa koleksi siswa:", err);
    return false;
  }
};
