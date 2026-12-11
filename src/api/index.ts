import { createSeedDatabase } from "@/mock/data";
import {
  DEFAULT_SETTINGS,
  type AuthSession,
  type AuditLogEntry,
  type Exercise,
  type Language,
  type MockDatabase,
  type Patient,
  type PatientMessage,
  type PatientSettings,
  type Physio,
  type Prescription,
  type Session,
} from "@/mock/types";

export type {
  AgentInsights,
  AuthSession,
  AuditLogEntry,
  Exercise,
  FaultCode,
  Language,
  Patient,
  PatientMessage,
  PatientSettings,
  Physio,
  Prescription,
  Rep,
  Role,
  Session,
  SessionFeedback,
} from "@/mock/types";
export { DEFAULT_SETTINGS, EXERCISE_LABELS, FAULT_LABELS } from "@/mock/types";

const DB_KEY = "physioai.mock.database.v1";
const AUTH_KEY = "physioai.mock.auth.v1";
const DRAFT_KEY = "physioai.mock.unsaved-session.v1";
const wait = (ms = 110) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const clone = <T>(value: T): T => structuredClone(value);

function loadDatabase(): MockDatabase {
  if (typeof window === "undefined") return createSeedDatabase();
  const saved = window.localStorage.getItem(DB_KEY);
  if (!saved) {
    const seed = createSeedDatabase();
    window.localStorage.setItem(DB_KEY, JSON.stringify(seed));
    return seed;
  }
  try {
    return JSON.parse(saved) as MockDatabase;
  } catch {
    const seed = createSeedDatabase();
    window.localStorage.setItem(DB_KEY, JSON.stringify(seed));
    return seed;
  }
}

function saveDatabase(database: MockDatabase) {
  if (typeof window !== "undefined") window.localStorage.setItem(DB_KEY, JSON.stringify(database));
}

export function validatePassword(password: string): string | null {
  if (password.length < 12) return "Use at least 12 characters.";
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password))
    return "Include both letters and numbers.";
  return null;
}

export function passwordStrength(password: string): { score: number; label: string } {
  let score = 0;
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;
  if (/\d/.test(password) && /[a-zA-Z]/.test(password)) score += 1;
  if (/[^a-zA-Z0-9]/.test(password)) score += 1;
  return {
    score,
    label: ["Not enough detail", "Fair", "Good", "Strong", "Very strong"][score] ?? "Fair",
  };
}

export async function signInPatient(identifier: string, password: string): Promise<AuthSession> {
  await wait();
  const validation = validatePassword(password);
  if (validation) throw new Error(validation);
  const database = loadDatabase();
  const normalized = identifier.trim().toLowerCase();
  const patient = database.patients.find(
    (item) => item.id.toLowerCase() === normalized || item.name.toLowerCase() === normalized,
  );
  if (!patient)
    throw new Error("We could not find that patient ID or name. Check it and try again.");
  return createAuth({ role: "patient", userId: patient.id, name: patient.name });
}

export async function signInPhysio(id: string, password: string): Promise<AuthSession> {
  await wait();
  const validation = validatePassword(password);
  if (validation) throw new Error(validation);
  const database = loadDatabase();
  const physio = database.physios.find((item) => item.id.toLowerCase() === id.trim().toLowerCase());
  if (!physio)
    throw new Error("We could not find that physiotherapist ID. Try DR001 for this demo.");
  return createAuth({ role: "clinic", userId: physio.id, name: physio.name });
}

export async function demoSignIn(role: "patient" | "clinic"): Promise<AuthSession> {
  await wait(70);
  const database = loadDatabase();
  return createAuth(
    role === "patient"
      ? {
          role,
          userId: "PT1042",
          name: database.patients.find((item) => item.id === "PT1042")?.name ?? "Patient",
        }
      : { role, userId: "DR001", name: database.physios[0]?.name ?? "Physiotherapist" },
  );
}

function createAuth(session: AuthSession): AuthSession {
  if (typeof window !== "undefined") window.localStorage.setItem(AUTH_KEY, JSON.stringify(session));
  return clone(session);
}

export async function registerPatient(
  name: string,
  password: string,
  language: Language,
): Promise<{ patient: Patient; auth: AuthSession }> {
  await wait();
  if (name.trim().length < 2) throw new Error("Enter your full name.");
  const validation = validatePassword(password);
  if (validation) throw new Error(validation);
  const database = loadDatabase();
  const nextNumber =
    Math.max(...database.patients.map((item) => Number(item.id.replace(/\D/g, "")))) + 1;
  const patient: Patient = {
    id: `PT${nextNumber}`,
    name: name.trim(),
    dob: "",
    notes: "New registration. Waiting for an initial physiotherapy prescription.",
    assignedPhysioId: "DR001",
    language,
  };
  database.patients.push(patient);
  database.settings[patient.id] = { ...DEFAULT_SETTINGS, language };
  saveDatabase(database);
  const auth = createAuth({ role: "patient", userId: patient.id, name: patient.name });
  return { patient: clone(patient), auth };
}

export async function getAuth(): Promise<AuthSession | null> {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(AUTH_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export async function signOut(): Promise<void> {
  await wait(40);
  if (typeof window !== "undefined") window.localStorage.removeItem(AUTH_KEY);
}

export async function getPatient(id: string): Promise<Patient> {
  await wait();
  const patient = loadDatabase().patients.find((item) => item.id === id);
  if (!patient) throw new Error("Patient not found.");
  return clone(patient);
}

export async function getPhysio(id = "DR001"): Promise<Physio> {
  await wait();
  const physio = loadDatabase().physios.find((item) => item.id === id);
  if (!physio) throw new Error("Physiotherapist not found.");
  return clone(physio);
}

export async function listPatients(): Promise<Patient[]> {
  await wait();
  return clone(loadDatabase().patients);
}

export async function addPatient(input: {
  name: string;
  dob: string;
  language: Language;
  notes: string;
}): Promise<Patient> {
  await wait();
  if (input.name.trim().length < 2) throw new Error("Enter the patient's full name.");
  const database = loadDatabase();
  const nextNumber =
    Math.max(...database.patients.map((item) => Number(item.id.replace(/\D/g, "")))) + 1;
  const patient: Patient = {
    ...input,
    id: `PT${nextNumber}`,
    name: input.name.trim(),
    assignedPhysioId: "DR001",
  };
  database.patients.push(patient);
  database.settings[patient.id] = { ...DEFAULT_SETTINGS, language: patient.language };
  database.audit.unshift(makeAudit(patient.id, "Added a patient"));
  saveDatabase(database);
  return clone(patient);
}

export async function getPrescription(patientId: string): Promise<Prescription | null> {
  await wait();
  const prescriptions = loadDatabase().prescriptions.filter((item) => item.patientId === patientId);
  return clone(prescriptions.at(-1) ?? null);
}

export async function getPrescriptionHistory(patientId: string): Promise<Prescription[]> {
  await wait();
  return clone(
    loadDatabase()
      .prescriptions.filter((item) => item.patientId === patientId)
      .reverse(),
  );
}

export async function savePrescription(
  input: Omit<Prescription, "id" | "createdAt">,
): Promise<Prescription> {
  await wait();
  if (input.targetReps < 1 || input.targetReps > 50)
    throw new Error("Target repetitions must be between 1 and 50.");
  if (input.targetRom < 10 || input.targetRom > 180)
    throw new Error("Target range must be between 10 and 180 degrees.");
  const database = loadDatabase();
  const prescription: Prescription = {
    ...input,
    id: `RX${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  database.prescriptions.push(prescription);
  database.audit.unshift(
    makeAudit(
      input.patientId,
      `Prescribed ${input.exercise.replace("_", " ")}: ${input.targetReps} reps at ${input.targetRom}°`,
    ),
  );
  saveDatabase(database);
  return clone(prescription);
}

export async function getPatientSessions(patientId: string): Promise<Session[]> {
  await wait();
  return clone(
    loadDatabase()
      .sessions.filter((item) => item.patientId === patientId)
      .sort((a, b) => b.date.localeCompare(a.date)),
  );
}

export async function getAllSessions(): Promise<Session[]> {
  await wait();
  return clone(loadDatabase().sessions);
}

export async function getSession(sessionId: string): Promise<Session> {
  await wait();
  const session = loadDatabase().sessions.find((item) => item.id === sessionId);
  if (!session) throw new Error("Session not found.");
  return clone(session);
}

export async function getPreviousSession(sessionId: string): Promise<Session | null> {
  await wait(60);
  const database = loadDatabase();
  const current = database.sessions.find((item) => item.id === sessionId);
  if (!current) return null;
  const previous = database.sessions
    .filter((item) => item.patientId === current.patientId && item.date < current.date)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  return clone(previous ?? null);
}

export async function createDraftSession(
  patientId: string,
  exercise: Exercise,
  completedReps?: number,
): Promise<Session> {
  await wait(60);
  const database = loadDatabase();
  const prescription = database.prescriptions.filter((item) => item.patientId === patientId).at(-1);
  const count = completedReps ?? prescription?.targetReps ?? 10;
  const targetRom = prescription?.targetRom ?? 120;
  const reps = Array.from({ length: count }, (_, index) => {
    const minAngle = 14 + (index % 3) * 2;
    const rom = Math.min(targetRom, 101 + (index % 4) * 5);
    const maxAngle = minAngle + rom;
    return {
      repNumber: index + 1,
      minAngle,
      maxAngle,
      rom,
      durationSec: 3.8 + (index % 3) * 0.4,
      qualityScore: 79 + (index % 4) * 4,
      faults: index % 4 === 2 ? ["TRUNK_LEAN" as const] : [],
      angles: Array.from({ length: 25 }, (_, point) =>
        Math.round(minAngle + (rom / 2) * (1 - Math.cos((point / 24) * Math.PI * 2))),
      ),
    };
  });
  const session: Session = {
    id: `S-DEMO-${Date.now()}`,
    patientId,
    exercise,
    date: new Date().toISOString(),
    totalReps: reps.length,
    meanRom: Math.round(reps.reduce((sum, rep) => sum + rep.rom, 0) / reps.length),
    meanQuality: Math.round(reps.reduce((sum, rep) => sum + rep.qualityScore, 0) / reps.length),
    reps,
    insights: {
      sessionId: `S-DEMO-${Date.now()}`,
      assessment: {
        qualityBand: "good",
        summary:
          "Simulated movement data shows mostly steady repetitions. This is not a clinical assessment.",
      },
      progress: {
        trend: "insufficient_history",
        summary:
          "This new session must be saved and reviewed before a progress statement is available.",
      },
      review: { needsPhysioAttention: false, flags: [] },
      coaching: {
        patientMessage: "Keep your trunk upright and move at a comfortable pace.",
        cueIds: ["TRUNK_LEAN"],
        status: "pending_review",
      },
      agentTrace: [
        {
          step: "Assessment",
          status: "complete",
          time: "0.6 s",
          detail: "Summarised simulated repetition data.",
        },
        {
          step: "Progress",
          status: "blocked",
          time: "0.1 s",
          detail: "Awaiting saved session history.",
        },
        {
          step: "Coaching",
          status: "complete",
          time: "0.5 s",
          detail: "Drafted a simple movement cue.",
        },
        {
          step: "Safety",
          status: "complete",
          time: "0.3 s",
          detail: "Applied the standard stop-if-painful wording.",
        },
        {
          step: "Final safety gate",
          status: "review",
          time: "0.1 s",
          detail: "Held for physiotherapist review.",
        },
      ],
    },
  };
  if (typeof window !== "undefined")
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(session));
  return clone(session);
}

export async function getDraftSession(): Promise<Session | null> {
  await wait();
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(DRAFT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Session;
  } catch {
    return null;
  }
}

export async function saveDraftSession(): Promise<Session> {
  await wait();
  const draft = await getDraftSession();
  if (!draft) throw new Error("This unsaved session has expired or was already discarded.");
  const database = loadDatabase();
  database.sessions.push(draft);
  saveDatabase(database);
  window.localStorage.removeItem(DRAFT_KEY);
  return clone(draft);
}

export async function discardDraftSession(): Promise<void> {
  await wait(50);
  if (typeof window !== "undefined") window.localStorage.removeItem(DRAFT_KEY);
}

export async function getPatientMessages(patientId: string): Promise<PatientMessage[]> {
  await wait();
  const database = loadDatabase();
  const approvedSessionIds = new Set(
    database.sessions
      .filter(
        (session) =>
          session.patientId === patientId && session.insights.coaching.status === "approved",
      )
      .map((session) => session.id),
  );
  return clone(
    database.feedback
      .filter((item) => approvedSessionIds.has(item.sessionId))
      .map((item) => ({
        id: item.id,
        sessionId: item.sessionId,
        physioId: item.physioId,
        physioName:
          database.physios.find((physio) => physio.id === item.physioId)?.name ??
          "Your physiotherapist",
        message: item.message,
        createdAt: item.createdAt,
        read: item.read ?? false,
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  );
}

export async function markMessageRead(patientId: string, messageId: string): Promise<void> {
  await wait(50);
  const database = loadDatabase();
  const message = database.feedback.find(
    (item) =>
      item.id === messageId &&
      database.sessions.some(
        (session) => session.id === item.sessionId && session.patientId === patientId,
      ),
  );
  if (message) message.read = true;
  saveDatabase(database);
}

export async function updateCoaching(
  sessionId: string,
  action: "approved" | "rejected" | "escalated",
  message: string,
  reason = "",
): Promise<Session> {
  await wait();
  const database = loadDatabase();
  const session = database.sessions.find((item) => item.id === sessionId);
  if (!session) throw new Error("Session not found.");
  if (action === "escalated") {
    session.insights.review.needsPhysioAttention = true;
    if (!session.insights.review.flags.includes("Escalated by physiotherapist"))
      session.insights.review.flags.push("Escalated by physiotherapist");
  } else {
    session.insights.coaching.status = action;
    session.insights.coaching.patientMessage = message;
    if (action === "approved") {
      const existing = database.feedback.find((item) => item.sessionId === sessionId);
      if (existing) existing.message = message;
      else
        database.feedback.push({
          id: `MSG${Date.now()}`,
          sessionId,
          physioId: "DR001",
          message,
          nextTargetReps: 10,
          createdAt: new Date().toISOString(),
          read: false,
        });
    }
    if (action === "rejected") {
      database.feedback = database.feedback.filter((item) => item.sessionId !== sessionId);
    }
  }
  database.audit.unshift(
    makeAudit(
      session.patientId,
      `${action === "approved" ? "Approved coaching" : action === "rejected" ? `Rejected coaching${reason ? `: ${reason}` : ""}` : "Escalated session"} for ${sessionId}`,
    ),
  );
  saveDatabase(database);
  return clone(session);
}

export async function getPatientNotes(patientId: string): Promise<string> {
  await wait();
  return getPatient(patientId).then((patient) => patient.notes);
}

export async function addPatientNote(patientId: string, note: string): Promise<Patient> {
  await wait();
  if (!note.trim()) throw new Error("Write a note before saving.");
  const database = loadDatabase();
  const patient = database.patients.find((item) => item.id === patientId);
  if (!patient) throw new Error("Patient not found.");
  patient.notes = `${patient.notes}\n${new Date().toLocaleDateString("en-GB")}: ${note.trim()}`;
  database.audit.unshift(makeAudit(patientId, "Added a clinical note"));
  saveDatabase(database);
  return clone(patient);
}

export async function listAudit(): Promise<AuditLogEntry[]> {
  await wait();
  return clone(loadDatabase().audit.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}

export async function logAudit(patientId: string, action: string): Promise<void> {
  await wait(40);
  const database = loadDatabase();
  database.audit.unshift(makeAudit(patientId, action));
  saveDatabase(database);
}

function makeAudit(patientId: string, action: string): AuditLogEntry {
  return {
    id: `AU${Date.now()}-${Math.round(Math.random() * 1000)}`,
    physioId: "DR001",
    patientId,
    action,
    createdAt: new Date().toISOString(),
  };
}

export async function getSettings(patientId: string): Promise<PatientSettings> {
  await wait(60);
  const database = loadDatabase();
  return clone(database.settings[patientId] ?? { ...DEFAULT_SETTINGS });
}

export async function updateSettings(
  patientId: string,
  settings: PatientSettings,
): Promise<PatientSettings> {
  await wait(50);
  const database = loadDatabase();
  database.settings[patientId] = clone(settings);
  saveDatabase(database);
  return clone(settings);
}

export async function exportPatientData(patientId: string): Promise<string> {
  await wait();
  const database = loadDatabase();
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      patient: database.patients.find((item) => item.id === patientId),
      prescriptions: database.prescriptions.filter((item) => item.patientId === patientId),
      sessions: database.sessions.filter((item) => item.patientId === patientId),
      messages: database.feedback.filter((item) =>
        database.sessions.some(
          (session) => session.id === item.sessionId && session.patientId === patientId,
        ),
      ),
      settings: database.settings[patientId],
    },
    null,
    2,
  );
}

export async function deleteMyData(patientId: string): Promise<void> {
  await wait();
  const database = loadDatabase();
  database.patients = database.patients.filter((item) => item.id !== patientId);
  database.prescriptions = database.prescriptions.filter((item) => item.patientId !== patientId);
  const sessionIds = new Set(
    database.sessions.filter((item) => item.patientId === patientId).map((item) => item.id),
  );
  database.sessions = database.sessions.filter((item) => item.patientId !== patientId);
  database.feedback = database.feedback.filter((item) => !sessionIds.has(item.sessionId));
  delete database.settings[patientId];
  saveDatabase(database);
  if (typeof window !== "undefined") window.localStorage.removeItem(AUTH_KEY);
}

export async function getLiveMonitor(patientId: string): Promise<{
  phase: string;
  reps: number;
  targetReps: number;
  angle: number;
  targetRom: number;
  tracking: string;
  updatedAt: string;
}> {
  await wait(45);
  const prescription = loadDatabase()
    .prescriptions.filter((item) => item.patientId === patientId)
    .at(-1);
  const tick = Math.floor(Date.now() / 2000);
  return {
    phase: "COUNT",
    reps: (tick % (prescription?.targetReps ?? 10)) + 1,
    targetReps: prescription?.targetReps ?? 10,
    angle: Math.round(72 + Math.sin(tick / 2) * 42),
    targetRom: prescription?.targetRom ?? 120,
    tracking: "Person detected · upper body visible",
    updatedAt: new Date().toISOString(),
  };
}

export function resetMockData(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(DB_KEY);
  window.localStorage.removeItem(AUTH_KEY);
  window.localStorage.removeItem(DRAFT_KEY);
}
