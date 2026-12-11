import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  CameraOff,
  CheckCircle2,
  Flag,
  Hand,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AngleGauge } from "@/components/angle-gauge";
import {
  createDraftSession,
  EXERCISE_LABELS,
  getPrescription,
  getSettings,
  type PatientSettings,
  type Prescription,
} from "@/api";
import { useAuth } from "@/components/auth";
import { Button } from "@/components/ui/button";
import { DemoLabel, EmptyState, QueryState, StatusBadge } from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";
import { Modal } from "@/components/modal";
import { useMockData } from "@/hooks/use-mock-data";
import { cn } from "@/lib/utils";

type Phase = "READY" | "CALIBRATE" | "COUNT" | "COMPLETE" | "CALIBRATION_FAILED" | "TRACKING_LOST";

export function PatientExercisePage() {
  const auth = useAuth();
  const query = useMockData(async () => {
    const [prescription, settings] = await Promise.all([
      getPrescription(auth.userId),
      getSettings(auth.userId),
    ]);
    return { prescription, settings };
  }, [auth.userId]);
  return (
    <QueryState query={query}>
      {({ prescription, settings }) =>
        prescription ? (
          <LiveExercise prescription={prescription} settings={settings} patientId={auth.userId} />
        ) : (
          <EmptyState
            title="No exercise to start yet"
            message="Your physiotherapist hasn’t added an exercise yet. Please return home — it will appear there when it’s ready."
            action={
              <Link to="/patient" className={buttonVariants()}>
                Return home
              </Link>
            }
          />
        )
      }
    </QueryState>
  );
}

function LiveExercise({
  prescription,
  settings,
  patientId,
}: {
  prescription: Prescription;
  settings: PatientSettings;
  patientId: string;
}) {
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>("READY");
  const [simulate, setSimulate] = useState(true);
  const [reps, setReps] = useState(0);
  const [angle, setAngle] = useState(18);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(!settings.voiceGuidance);
  const [calibrationLeft, setCalibrationLeft] = useState(15);
  const [stopOpen, setStopOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const target = prescription.targetReps;

  const speak = useCallback(
    (text: string) => {
      if (muted || !("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    },
    [muted],
  );

  useEffect(() => {
    if (simulate) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      return;
    }
    let active = true;
    setCameraError("");
    void navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "user" }, audio: false })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      })
      .catch(() =>
        setCameraError(
          "We couldn’t open your camera. Check your browser’s camera permission, or switch on simulated movement to continue.",
        ),
      );
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [simulate]);

  useEffect(() => {
    if (phase !== "CALIBRATE") return;
    setCalibrationLeft(15);
    const interval = window.setInterval(
      () => setCalibrationLeft((value) => Math.max(0, value - 1)),
      1000,
    );
    const complete = window.setTimeout(() => {
      setPhase("COUNT");
      speak("Calibration complete. Begin moving slowly.");
    }, 4000);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(complete);
    };
  }, [phase, speak]);

  useEffect(() => {
    if (phase !== "COUNT" || paused) return;
    const interval = window.setInterval(
      () => setAngle(Math.round(80 + Math.sin(Date.now() / 480) * 62)),
      100,
    );
    return () => window.clearInterval(interval);
  }, [phase, paused]);

  useEffect(() => {
    if (phase !== "COUNT" || paused || !simulate) return;
    const interval = window.setInterval(() => {
      setReps((current) => {
        const next = Math.min(target, current + 1);
        speak(`Repetition ${next}`);
        if ("vibrate" in navigator) navigator.vibrate?.(45);
        if (next >= target) window.setTimeout(() => setPhase("COMPLETE"), 450);
        return next;
      });
    }, 1500);
    return () => window.clearInterval(interval);
  }, [phase, paused, simulate, speak, target]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.scale(ratio, ratio);
    context.clearRect(0, 0, width, height);
    const styles = getComputedStyle(document.documentElement);
    const role = styles.getPropertyValue("--role").trim();
    const warning = styles.getPropertyValue("--navy").trim() || "#17365D";
    // Scale the simulated skeleton to the available space so it fits on small screens.
    const k = Math.min(width / 420, height / 330, 1.4);
    context.lineCap = "round";
    context.lineJoin = "round";
    context.strokeStyle = role;
    context.lineWidth = 7 * k;
    const cx = width * 0.46,
      cy = height * 0.5 - 40 * k;
    context.beginPath();
    context.arc(cx, cy - 65 * k, 28 * k, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.moveTo(cx, cy - 35 * k);
    context.lineTo(cx, cy + 95 * k);
    context.moveTo(cx, cy + 95 * k);
    context.lineTo(cx - 38 * k, cy + 175 * k);
    context.moveTo(cx, cy + 95 * k);
    context.lineTo(cx + 38 * k, cy + 175 * k);
    context.stroke();
    const shoulder = { x: cx, y: cy };
    const elbow = { x: cx + 75 * k, y: cy + 55 * k };
    const radians = (angle * Math.PI) / 180;
    const wrist = {
      x: elbow.x + Math.cos(radians) * 70 * k,
      y: elbow.y - Math.sin(radians) * 70 * k,
    };
    context.strokeStyle = warning;
    context.lineWidth = 10 * k;
    context.beginPath();
    context.moveTo(shoulder.x, shoulder.y);
    context.lineTo(elbow.x, elbow.y);
    context.lineTo(wrist.x, wrist.y);
    context.stroke();
    context.fillStyle = role;
    [shoulder, elbow, wrist].forEach((point) => {
      context.beginPath();
      context.arc(point.x, point.y, 8 * k, 0, Math.PI * 2);
      context.fill();
    });
    context.strokeStyle = warning;
    context.lineWidth = 3 * k;
    context.beginPath();
    context.arc(elbow.x, elbow.y, 34 * k, -Math.PI / 2, -radians, true);
    context.stroke();
  }, [angle, phase, simulate]);

  const finish = async () => {
    if (reps === 0) {
      await navigate({ to: "/patient" });
      return;
    }
    setSaving(true);
    try {
      await createDraftSession(patientId, prescription.exercise, reps);
      await navigate({ to: "/patient/results" });
    } finally {
      setSaving(false);
    }
  };
  const resume = () => {
    setPhase("COUNT");
    setPaused(false);
  };
  const cue = paused
    ? "Session paused. Take a rest if you need one."
    : reps % 4 === 2
      ? "Keep your upper body steady."
      : angle > prescription.targetRom
        ? "Stay within a comfortable range."
        : reps > 0
          ? "You’re doing well. Move slowly and steadily."
          : "Move slowly and steadily.";
  const message =
    phase === "READY"
      ? "When you’re in position, select “I’m ready”. We’ll calibrate first."
      : phase === "CALIBRATE"
        ? `Calibrating — move slowly through a comfortable range. Up to ${calibrationLeft} seconds remaining.`
        : cue;
  const status = paused
    ? { label: "Paused", tone: "neutral" as const }
    : phase === "READY"
      ? { label: "Getting ready", tone: "brand" as const }
      : phase === "CALIBRATE"
        ? { label: "Calibrating", tone: "info" as const }
        : { label: "Counting repetitions", tone: "good" as const };
  const progress = Math.round((reps / target) * 100);

  if (phase === "CALIBRATION_FAILED")
    return (
      <TerminalCard
        icon={<RotateCcw className="size-8" />}
        title="We couldn’t detect your position. Let’s try again."
        message="Stand where your whole upper body is visible, then move slowly through a comfortable range. Calibration takes up to 15 seconds."
      >
        <Button size="lg" onClick={() => setPhase("CALIBRATE")}>
          <RotateCcw />
          Try calibration again
        </Button>
        <Button variant="outline" size="lg" onClick={() => setPhase("READY")}>
          Back to the start
        </Button>
      </TerminalCard>
    );
  if (phase === "TRACKING_LOST")
    return (
      <TerminalCard
        icon={<CameraOff className="size-8" />}
        title="We can’t see your movement clearly"
        message="Please adjust your position so your upper body is visible, and check the lighting. Your completed repetitions are kept."
      >
        <Button size="lg" onClick={resume}>
          <Play />
          Resume exercise
        </Button>
        <Button variant="outline" size="lg" onClick={() => void finish()} loading={saving}>
          Finish with {reps} {reps === 1 ? "repetition" : "repetitions"}
        </Button>
      </TerminalCard>
    );
  if (phase === "COMPLETE")
    return (
      <TerminalCard
        tone="good"
        icon={<CheckCircle2 className="size-8" />}
        title="Exercise complete"
        message={`You completed ${reps} ${reps === 1 ? "repetition" : "repetitions"}. Next, you’ll see a short summary and can choose whether to save it.`}
      >
        <Button size="lg" onClick={() => void finish()} loading={saving}>
          See my summary
          <ArrowRight />
        </Button>
      </TerminalCard>
    );

  return (
    <div className="page-enter mx-auto max-w-[1440px]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-role">
            {EXERCISE_LABELS[prescription.exercise]}
          </p>
          <h1 className="text-[1.75rem] font-bold tracking-tight text-heading sm:text-[2rem]">
            Live exercise
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span role="status" aria-live="polite">
            <StatusBadge tone={status.tone} label={status.label} />
          </span>
          <DemoLabel label={simulate ? "Simulated movement" : "Simulated tracking"} />
          <Button
            variant="outline"
            size="sm"
            aria-pressed={!muted}
            onClick={() => setMuted((value) => !value)}
          >
            {muted ? <VolumeX /> : <Volume2 />}
            {muted ? "Voice off" : "Voice on"}
          </Button>
        </div>
      </div>

      <div
        className="mb-4 flex items-center gap-3 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-[0.95rem]"
        role="note"
      >
        <Hand className="size-5 shrink-0 text-warning" aria-hidden="true" />
        <p>
          <strong className="font-semibold">Stop if you feel pain.</strong> This prototype does not
          detect pain or give a diagnosis.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] lg:gap-6">
        <section aria-label="Movement view" className="card-surface flex overflow-hidden">
          <div className="relative aspect-[4/3] w-full bg-surface-soft lg:aspect-auto lg:min-h-[32rem]">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={cn(
                "absolute inset-0 size-full -scale-x-100 object-cover",
                simulate && "hidden",
              )}
              aria-label="Live camera preview. Never recorded."
            />
            <canvas
              ref={canvasRef}
              className="absolute inset-0 size-full"
              role="img"
              aria-label={`Simulated skeleton overlay. Current angle ${angle} degrees.`}
            />
            {paused ? (
              <div className="absolute inset-0 grid place-items-center bg-background/85 p-4 text-center backdrop-blur-sm">
                <div>
                  <Pause className="mx-auto size-10 text-role" aria-hidden="true" />
                  <p className="mt-3 text-xl font-semibold text-heading">Session paused</p>
                  <p className="mt-1 text-muted-foreground">
                    Counting has stopped. Take your time.
                  </p>
                  <Button size="lg" className="mt-4" onClick={() => setPaused(false)}>
                    <Play />
                    Resume
                  </Button>
                </div>
              </div>
            ) : null}
            <span className="absolute left-3.5 top-3.5 rounded-full border border-border bg-card/95 px-3.5 py-1.5 text-sm font-medium text-heading shadow-xs">
              {simulate ? "Simulated movement" : "Live preview · not recorded · simulated overlay"}
            </span>
          </div>
        </section>

        <div className="flex flex-col gap-4" aria-label="Your progress this session">
          {/* Repetition counter card */}
          <section className="card-surface p-5 sm:p-6" aria-live="polite" aria-atomic="true">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-muted-foreground">Repetitions</p>
              <span className="tabular rounded-full bg-role-soft px-2.5 py-0.5 text-xs font-semibold text-role">
                {progress}%
              </span>
            </div>
            <p className="tabular mt-2 text-[2.75rem] font-bold leading-none tracking-tight text-heading sm:text-[3rem]">
              {reps}
              <span className="ml-2 text-xl font-semibold text-muted-foreground">of {target}</span>
            </p>
            <div
              className="mt-4 h-3 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-label="Repetitions completed"
              aria-valuemin={0}
              aria-valuemax={target}
              aria-valuenow={reps}
            >
              <div
                className="h-full rounded-full bg-role transition-[width] duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </section>

          {/* Joint-angle and target-angle cards */}
          <div className="grid grid-cols-2 gap-4">
            <section className="card-surface p-4 sm:p-5">
              <p className="text-sm font-semibold text-muted-foreground">Current angle</p>
              <p className="tabular mt-1.5 text-[2rem] font-bold leading-none tracking-tight text-heading sm:text-[2.35rem]">
                {angle}°
              </p>
            </section>
            <section className="card-surface p-4 sm:p-5">
              <p className="text-sm font-semibold text-muted-foreground">Target angle</p>
              <p className="tabular mt-1.5 text-[2rem] font-bold leading-none tracking-tight text-role sm:text-[2.35rem]">
                {prescription.targetRom}°
              </p>
            </section>
          </div>

          <section className="card-surface p-5">
            <AngleGauge angle={angle} target={prescription.targetRom} showValue={false} />
          </section>

          {/* Movement feedback card */}
          <section
            className="rounded-[18px] border border-role/20 bg-role-soft p-5"
            aria-live="polite"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-role">
              {phase === "CALIBRATE" ? "Calibration" : "Movement guidance"}
            </p>
            <p className="mt-1.5 text-lg font-semibold leading-snug text-heading">{message}</p>
          </section>
        </div>
      </div>

      {cameraError ? (
        <p
          className="mt-4 rounded-lg border border-danger/25 bg-danger-soft p-3 text-[0.95rem] font-medium text-danger"
          role="alert"
        >
          {cameraError}
        </p>
      ) : null}

      <div className="sticky bottom-0 z-20 -mx-4 mt-4 border-t border-border bg-card/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:p-4 sm:shadow-[var(--shadow-card)]">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <label className="flex min-h-12 cursor-pointer items-center gap-3 text-[0.95rem] font-medium">
            <input
              type="checkbox"
              checked={simulate}
              onChange={(event) => setSimulate(event.target.checked)}
              className="size-5 accent-[var(--color-role)]"
            />
            Simulated movement
            <span className="text-sm font-normal text-muted-foreground">(prototype)</span>
          </label>
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Button
              variant="danger-outline"
              size="lg"
              onClick={() => setStopOpen(true)}
              className={cn(phase !== "COUNT" && phase !== "READY" && "col-span-2")}
            >
              <Square className="size-4" fill="currentColor" />
              Stop exercise
            </Button>
            {phase === "COUNT" ? (
              <Button variant="outline" size="lg" onClick={() => setPaused((value) => !value)}>
                {paused ? <Play /> : <Pause />}
                {paused ? "Resume" : "Pause"}
              </Button>
            ) : null}
            {phase === "READY" ? (
              <Button
                size="lg"
                onClick={() => {
                  setPhase("CALIBRATE");
                  speak("Move slowly through your comfortable range.");
                }}
              >
                I’m ready
                <ArrowRight />
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <details className="mt-4 rounded-xl border border-dashed border-input bg-surface-soft p-4">
        <summary className="min-h-8 cursor-pointer text-[0.95rem] font-medium text-muted-foreground">
          Prototype controls (for demonstration only)
        </summary>
        <p className="mt-2 text-sm text-muted-foreground">
          Use these to preview how the app responds to tracking problems.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => setPhase("TRACKING_LOST")}>
            Simulate tracking loss
          </Button>
          {phase === "CALIBRATE" ? (
            <Button size="sm" variant="outline" onClick={() => setPhase("CALIBRATION_FAILED")}>
              Simulate calibration failure
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setReps(target);
              setPhase("COMPLETE");
            }}
          >
            <Flag />
            Complete demo now
          </Button>
        </div>
      </details>

      {stopOpen ? (
        <Modal
          tone="danger"
          title="Stop this exercise?"
          description={
            reps
              ? `You’ve completed ${reps} ${reps === 1 ? "repetition" : "repetitions"}. Nothing is saved automatically — you can review your summary before deciding.`
              : "Nothing has been recorded yet. You’ll return to your home page."
          }
          onClose={() => setStopOpen(false)}
        >
          <p className="mb-5 flex items-start gap-2 rounded-lg bg-warning-soft p-3 text-[0.95rem]">
            <Hand className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
            If you feel pain, stop now and contact your physiotherapist.
          </p>
          <div className="flex flex-col gap-3">
            <Button variant="danger" size="lg" onClick={() => void finish()} loading={saving}>
              {reps ? "Stop and review summary" : "Stop and return home"}
            </Button>
            <Button variant="outline" size="lg" onClick={() => setStopOpen(false)}>
              Keep exercising
            </Button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function TerminalCard({
  icon,
  title,
  message,
  children,
  tone = "brand",
}: {
  icon: React.ReactNode;
  title: string;
  message: string;
  children: React.ReactNode;
  tone?: "brand" | "good";
}) {
  return (
    <div
      className="page-enter card-surface mx-auto mt-6 max-w-xl p-7 text-center sm:mt-10 sm:p-10"
      role="status"
      aria-live="polite"
    >
      <span
        className={cn(
          "mx-auto grid size-16 place-items-center rounded-2xl",
          tone === "good" ? "bg-success-soft text-success" : "bg-role-soft text-role",
        )}
        aria-hidden="true"
      >
        {icon}
      </span>
      <h1 className="mt-6 text-balance text-2xl font-bold tracking-tight">{title}</h1>
      <p className="mt-3 text-[1.0625rem] leading-7 text-muted-foreground">{message}</p>
      <div className="mt-7 flex flex-col gap-3">{children}</div>
      <p className="mt-6 flex items-center justify-center gap-2 text-[0.95rem] text-muted-foreground">
        <Hand className="size-4 text-warning" aria-hidden="true" />
        Stop if you feel pain.
      </p>
    </div>
  );
}
