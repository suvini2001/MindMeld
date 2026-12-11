import { beforeEach, describe, expect, it } from "vitest";
import {
  createDraftSession,
  discardDraftSession,
  getDraftSession,
  getPatientMessages,
  getPatientSessions,
  getPrescription,
  passwordStrength,
  saveDraftSession,
  savePrescription,
  signInPatient,
  updateCoaching,
  validatePassword,
} from "@/api";

describe("PhysioAI prototype rules", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("requires passwords of at least 12 characters with letters and numbers", () => {
    expect(validatePassword("short")).toBe("Use at least 12 characters.");
    expect(validatePassword("onlylettersx")).toBe("Include both letters and numbers.");
    expect(validatePassword("PhysioDemo2026")).toBeNull();
    expect(passwordStrength("PhysioDemo2026!!").label).toBe("Very strong");
  });

  it("accepts the documented patient demo credentials", async () => {
    await expect(signInPatient("PT1042", "PhysioDemo2026")).resolves.toMatchObject({
      role: "patient",
      userId: "PT1042",
      name: "Nimali Fernando",
    });
  });

  it("keeps pending coaching out of the patient message list", async () => {
    const messages = await getPatientMessages("PT1042");
    expect(messages.some((message) => message.sessionId === "S1042-08")).toBe(false);
    expect(messages.every((message) => message.message.length > 0)).toBe(true);
  });

  it("makes coaching visible only after physiotherapist approval", async () => {
    const reviewedMessage = "Keep your trunk upright and move comfortably.";
    await updateCoaching("S1042-08", "approved", reviewedMessage);
    const messages = await getPatientMessages("PT1042");
    expect(messages.find((message) => message.sessionId === "S1042-08")?.message).toBe(
      reviewedMessage,
    );
  });

  it("removes a rejected coaching message from the patient message list", async () => {
    await updateCoaching("S1042-08", "approved", "A reviewed message");
    await updateCoaching("S1042-08", "rejected", "", "Not suitable for this session");
    const messages = await getPatientMessages("PT1042");
    expect(messages.some((message) => message.sessionId === "S1042-08")).toBe(false);
  });

  it("escalates a session for attention without releasing its pending coaching", async () => {
    const session = await updateCoaching("S1042-08", "escalated", "Draft stays private");
    expect(session.insights.review.needsPhysioAttention).toBe(true);
    expect(session.insights.review.flags).toContain("Escalated by physiotherapist");
    expect(session.insights.coaching.status).toBe("pending_review");
    const messages = await getPatientMessages("PT1042");
    expect(messages.some((message) => message.sessionId === "S1042-08")).toBe(false);
  });

  it("limits prescriptions to 1–50 repetitions and 10–180 degrees", async () => {
    const valid = {
      patientId: "PT1042",
      exercise: "elbow_flexion" as const,
      targetReps: 12,
      targetRom: 125,
      notes: "Move comfortably.",
    };
    await expect(savePrescription(valid)).resolves.toMatchObject({
      targetReps: 12,
      targetRom: 125,
    });
    await expect(savePrescription({ ...valid, targetReps: 0 })).rejects.toThrow("between 1 and 50");
    await expect(savePrescription({ ...valid, targetReps: 51 })).rejects.toThrow(
      "between 1 and 50",
    );
    await expect(savePrescription({ ...valid, targetRom: 9 })).rejects.toThrow(
      "between 10 and 180",
    );
    await expect(savePrescription({ ...valid, targetRom: 181 })).rejects.toThrow(
      "between 10 and 180",
    );
    expect((await getPrescription("PT1042"))?.targetReps).toBe(12);
  });

  it("adds a draft to history only when the patient saves it", async () => {
    const before = await getPatientSessions("PT1042");
    await createDraftSession("PT1042", "elbow_flexion", 4);
    expect((await getDraftSession())?.totalReps).toBe(4);
    expect(await getPatientSessions("PT1042")).toHaveLength(before.length);
    const saved = await saveDraftSession();
    expect(saved.totalReps).toBe(4);
    expect(await getDraftSession()).toBeNull();
    expect(await getPatientSessions("PT1042")).toHaveLength(before.length + 1);
  });

  it("discards an unsaved draft without adding it to history", async () => {
    const before = await getPatientSessions("PT1042");
    await createDraftSession("PT1042", "elbow_flexion", 3);
    await discardDraftSession();
    expect(await getDraftSession()).toBeNull();
    expect(await getPatientSessions("PT1042")).toHaveLength(before.length);
  });
});
