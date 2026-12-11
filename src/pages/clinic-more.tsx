import { useEffect, useState } from "react";
import { Activity, Download, Printer, Radio, Search } from "lucide-react";
import { toast } from "sonner";
import {
  EXERCISE_LABELS,
  getLiveMonitor,
  getPatient,
  getPatientSessions,
  getPhysio,
  getPrescription,
  listAudit,
  listPatients,
  logAudit,
} from "@/api";
import { useMockData } from "@/hooks/use-mock-data";
import { AngleGauge } from "@/components/angle-gauge";
import {
  BRAND,
  DemoLabel,
  EmptyState,
  InlineNotice,
  LogoMark,
  MetricCard,
  PageHeader,
  QueryState,
  StatusBadge,
  formatDate,
} from "@/components/shared";
import { Button, inputStyles } from "@/components/ui/button";
import { ProgressCharts, rangeSummary } from "@/components/progress-charts";
import { downloadText } from "@/pages/patient-more";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------
 * Live monitor (simulated)
 * ---------------------------------------------------------------------- */

const phaseLabels: Record<string, string> = {
  READY: "Getting ready",
  CALIBRATE: "Calibrating",
  COUNT: "Counting repetitions",
  COMPLETE: "Complete",
};

export function ClinicMonitorPage() {
  const patients = useMockData(listPatients);
  const [selected, setSelected] = useState("PT1042");
  const query = useMockData(() => getLiveMonitor(selected), [selected]);
  useEffect(() => {
    let active = true;
    const timer = window.setInterval(() => {
      void getLiveMonitor(selected)
        .then((data) => {
          if (active) query.setData(data);
        })
        .catch(() => {});
    }, 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [selected, query.setData]);
  return (
    <div className="page-enter">
      <PageHeader
        eyebrow="Remote session view"
        title="Live monitor"
        description="Simulated movement telemetry, refreshed every 2 seconds. This is not a real-time connection to a patient, and no video is transmitted or stored."
        action={<DemoLabel label="Simulated monitoring" />}
      />
      <QueryState query={patients}>
        {(data) =>
          data.length ? (
            <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
              <div>
                <label htmlFor="monitor-patient" className="mb-2 block text-sm font-semibold">
                  Patient
                </label>
                <select
                  id="monitor-patient"
                  className={inputStyles}
                  value={selected}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  {data
                    .filter((p) => p.id !== "PT1049")
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.id}
                      </option>
                    ))}
                </select>
                <InlineNotice tone="neutral" className="mt-4">
                  Only the patient can stop their exercise. Review movement data without inferring
                  pain or a diagnosis.
                </InlineNotice>
              </div>
              <QueryState query={query}>
                {(live) => (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center gap-3">
                      <StatusBadge
                        tone="info"
                        label="Simulated session"
                        icon={<Activity className="live-dot size-3.5" aria-hidden="true" />}
                      />
                      <span className="tabular text-sm text-muted-foreground" aria-live="off">
                        Last update {new Date(live.updatedAt).toLocaleTimeString("en-GB")}
                      </span>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <MetricCard
                        size="compact"
                        label="Session state"
                        value={phaseLabels[live.phase] ?? live.phase}
                      />
                      <MetricCard
                        size="compact"
                        label="Repetitions"
                        value={`${live.reps} of ${live.targetReps}`}
                      />
                      <MetricCard
                        size="compact"
                        label="Current joint angle"
                        value={`${live.angle}°`}
                        detail={`Target ${live.targetRom}°`}
                      />
                    </div>
                    <div className="grid gap-5 md:grid-cols-2">
                      <section className="card-surface p-6" aria-labelledby="angle-title">
                        <h2 id="angle-title" className="text-lg font-semibold">
                          Joint angle
                        </h2>
                        <p className="text-sm text-muted-foreground">
                          Simulated values · not a video of the patient
                        </p>
                        <div className="mt-4">
                          <AngleGauge angle={live.angle} target={live.targetRom} />
                        </div>
                      </section>
                      <section className="card-surface p-6" aria-labelledby="tracking-title">
                        <h2
                          id="tracking-title"
                          className="flex items-center gap-2 text-lg font-semibold"
                        >
                          <Radio className="size-5 text-role" aria-hidden="true" />
                          Tracking status
                        </h2>
                        <div className="mt-4">
                          <StatusBadge tone="good" label="Person in view (simulated)" />
                        </div>
                        <p className="mt-3 leading-7 text-muted-foreground">{live.tracking}</p>
                        <p className="mt-4 text-sm text-muted-foreground">
                          No warnings in this simulated session.
                        </p>
                      </section>
                    </div>
                  </div>
                )}
              </QueryState>
            </div>
          ) : (
            <EmptyState
              title="No patients to monitor"
              message="Add a patient to make them available in the simulated monitor."
            />
          )
        }
      </QueryState>
    </div>
  );
}

/* -------------------------------------------------------------------------
 * Audit log
 * ---------------------------------------------------------------------- */

export function ClinicAuditPage() {
  const query = useMockData(listAudit);
  const [filter, setFilter] = useState("");
  const [action, setAction] = useState("all");
  const matches = (e: { action: string; patientId: string; physioId: string }) =>
    `${e.action} ${e.patientId} ${e.physioId}`
      .toLowerCase()
      .includes(filter.toLowerCase().trim()) &&
    (action === "all" || e.action.toLowerCase().includes(action));
  const exportCsv = () => {
    const rows = (query.data ?? []).filter(matches);
    const quote = (s: string) => `"${s.replaceAll('"', '""')}"`;
    downloadText(
      "Physio,Action,Patient,Date\n" +
        rows
          .map((e) => [e.physioId, e.action, e.patientId, e.createdAt].map(quote).join(","))
          .join("\n"),
      "physioai-audit.csv",
      "text/csv",
    );
    toast.success("Audit export downloaded");
  };
  return (
    <div className="page-enter">
      <PageHeader
        eyebrow="Accountability"
        title="Audit log"
        description="Every view and change to a patient record, with who did it and when."
        action={
          <Button variant="outline" onClick={exportCsv}>
            <Download />
            Export CSV
          </Button>
        }
      />
      <div className="card-surface mb-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <div className="relative min-w-0 flex-1">
          <label
            htmlFor="audit-search"
            className="mb-1.5 block text-sm font-medium text-muted-foreground"
          >
            Search
          </label>
          <Search
            className="pointer-events-none absolute left-4 top-[2.55rem] size-5 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            id="audit-search"
            type="search"
            className={cn(inputStyles, "pl-12")}
            placeholder="Patient ID, clinician or action"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
        <div>
          <label
            htmlFor="audit-action"
            className="mb-1.5 block text-sm font-medium text-muted-foreground"
          >
            Action type
          </label>
          <select
            id="audit-action"
            className={cn(inputStyles, "sm:w-56")}
            value={action}
            onChange={(e) => setAction(e.target.value)}
          >
            <option value="all">All actions</option>
            <option value="viewed">Viewed records</option>
            <option value="approved">Approved coaching</option>
            <option value="rejected">Rejected coaching</option>
            <option value="prescri">Prescriptions</option>
            <option value="note">Clinical notes</option>
            <option value="export">Exports</option>
          </select>
        </div>
      </div>
      <QueryState query={query}>
        {(data) => {
          const rows = data.filter(matches);
          return rows.length ? (
            <section className="card-clinical overflow-hidden">
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-[0.95rem]">
                  <caption className="sr-only">Audit entries ({rows.length})</caption>
                  <thead className="border-b border-border bg-surface-soft text-sm text-heading">
                    <tr>
                      {["When", "Physiotherapist", "Action", "Patient"].map((h) => (
                        <th key={h} scope="col" className="px-5 py-3.5 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.map((e) => (
                      <tr key={e.id} className="transition-colors hover:bg-role-soft/35">
                        <td className="tabular whitespace-nowrap px-5 py-3 text-sm text-muted-foreground">
                          {new Date(e.createdAt).toLocaleString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="tabular px-5 py-3 font-medium">{e.physioId}</td>
                        <td className="px-5 py-3">{e.action}</td>
                        <td className="tabular px-5 py-3">{e.patientId || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-border px-5 py-3 text-sm text-muted-foreground">
                Showing {rows.length} of {data.length} entries
              </p>
            </section>
          ) : (
            <EmptyState
              title="No matching audit entries"
              message="Try a different search or choose “All actions”."
            />
          );
        }}
      </QueryState>
    </div>
  );
}

/* -------------------------------------------------------------------------
 * Reports (A4 printable)
 * ---------------------------------------------------------------------- */

export function ClinicReportsPage() {
  const patients = useMockData(listPatients);
  const [selected, setSelected] = useState("PT1042");
  const report = useMockData(async () => {
    const [patient, sessions, prescription, physio] = await Promise.all([
      getPatient(selected),
      getPatientSessions(selected),
      getPrescription(selected),
      getPhysio(),
    ]);
    return { patient, sessions, prescription, physio };
  }, [selected]);
  const print = async () => {
    await logAudit(selected, "Exported a printable progress report");
    window.print();
  };
  return (
    <div className="page-enter">
      <div className="no-print">
        <PageHeader
          eyebrow="Patient reports"
          title="Progress reports"
          description="Prepare a printable A4 report. To save a PDF, choose “Save as PDF” in your browser’s print window."
          action={
            <Button onClick={() => void print()} disabled={report.loading || Boolean(report.error)}>
              <Printer />
              Print or save as PDF
            </Button>
          }
        />
        <QueryState query={patients}>
          {(data) => (
            <div className="mb-6 max-w-md">
              <label htmlFor="report-patient" className="mb-2 block text-sm font-semibold">
                Patient
              </label>
              <select
                id="report-patient"
                className={inputStyles}
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
              >
                {data.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.id}
                  </option>
                ))}
              </select>
            </div>
          )}
        </QueryState>
      </div>
      <QueryState query={report}>
        {({ patient, sessions, prescription, physio }) => (
          <article
            className="card-surface mx-auto max-w-[210mm] p-6 sm:p-10 print:max-w-none print:border-0 print:p-0"
            aria-label={`Progress report for ${patient.name}`}
          >
            <header className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-center gap-3">
                <LogoMark className="size-11" />
                <div>
                  <p className="text-lg font-bold tracking-tight text-navy">
                    Physio<span className="text-role">AI</span>
                  </p>
                  <p className="text-sm text-muted-foreground">{BRAND.tagline}</p>
                </div>
              </div>
              <div className="text-sm text-muted-foreground sm:text-right">
                <p>
                  Prepared{" "}
                  {formatDate(new Date().toISOString(), {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
                <p>By {physio.name}</p>
              </div>
            </header>
            <div className="py-6">
              <h1 className="text-2xl font-bold tracking-tight">Movement progress report</h1>
              <dl className="mt-4 grid gap-x-8 gap-y-2 text-[0.95rem] sm:grid-cols-2">
                <div className="flex gap-2">
                  <dt className="text-muted-foreground">Patient:</dt>
                  <dd className="font-semibold">{patient.name}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="text-muted-foreground">Patient ID:</dt>
                  <dd className="tabular font-semibold">{patient.id}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="text-muted-foreground">Date of birth:</dt>
                  <dd>{patient.dob ? formatDate(patient.dob) : "Not supplied"}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="text-muted-foreground">Preferred language:</dt>
                  <dd>{patient.language}</dd>
                </div>
              </dl>
            </div>
            <div className="mb-6 grid gap-3 sm:grid-cols-3 print:grid-cols-3">
              <MetricCard size="compact" label="Recorded sessions" value={sessions.length} />
              <MetricCard
                size="compact"
                label="Latest measured range"
                value={sessions[0] ? `${sessions[0].meanRom}°` : "No data"}
              />
              <MetricCard
                size="compact"
                label="Current prescription"
                value={prescription ? `${prescription.targetRom}°` : "None"}
                detail={
                  prescription
                    ? `${EXERCISE_LABELS[prescription.exercise]} · ${prescription.targetReps} reps`
                    : undefined
                }
              />
            </div>
            {sessions.length ? (
              <ProgressCharts sessions={sessions} targetRom={prescription?.targetRom ?? 120} />
            ) : (
              <EmptyState
                title="No recorded sessions"
                message="There is no movement data to chart for this patient yet."
              />
            )}
            <section className="print-card mt-6 space-y-5 border-t border-border pt-6">
              <div>
                <h2 className="text-lg font-semibold">Recorded session metrics</h2>
                <p className="mt-1 text-[0.95rem] leading-7">
                  {rangeSummary(sessions, prescription?.targetRom ?? 120, "clinic")}
                </p>
              </div>
              <div>
                <h2 className="text-lg font-semibold">Recorded trend</h2>
                <p className="mt-1 text-[0.95rem] leading-7">
                  {sessions.length < 3
                    ? "Insufficient history to describe a movement trend."
                    : sessions[0]?.insights.progress.summary}
                </p>
              </div>
              <div>
                <h2 className="text-lg font-semibold">Clinician notes</h2>
                <p className="mt-1 whitespace-pre-line text-[0.95rem] leading-7">
                  {patient.notes || "No notes recorded."}
                </p>
              </div>
              <div>
                <h2 className="text-lg font-semibold">Current prescription notes</h2>
                <p className="mt-1 text-[0.95rem] leading-7">
                  {prescription?.notes ?? "No prescription has been created."}
                </p>
              </div>
            </section>
            <footer className="mt-8 border-t border-border pt-4 text-sm leading-6 text-muted-foreground">
              PhysioAI · {BRAND.disclosure} Fictional demonstration data. Measured movement trends
              do not diagnose a condition or establish recovery. Patient guidance is reviewed by a
              physiotherapist.
            </footer>
          </article>
        )}
      </QueryState>
    </div>
  );
}
