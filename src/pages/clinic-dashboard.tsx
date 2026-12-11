import { Link } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Users,
} from "lucide-react";
import { EXERCISE_LABELS, getPhysio } from "@/api";
import { loadPatientSummaries } from "@/lib/clinic-data";
import { useMockData } from "@/hooks/use-mock-data";
import {
  Avatar,
  DemoLabel,
  EmptyState,
  MetricCard,
  PageHeader,
  QueryState,
  StatusBadge,
  formatDate,
} from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";

export function ClinicDashboardPage() {
  const query = useMockData(async () => {
    const [summaries, physio] = await Promise.all([loadPatientSummaries(), getPhysio()]);
    return { summaries, physio };
  });
  return (
    <div className="page-enter">
      <QueryState query={query}>
        {({ summaries, physio }) => {
          const attention = summaries
            .filter((s) => s.attention)
            .sort((a, b) => b.urgency - a.urgency);
          const sessions = summaries.flatMap((s) => s.sessions);
          const pending = sessions
            .filter((s) => s.insights.coaching.status === "pending_review")
            .sort((a, b) => b.date.localeCompare(a.date));
          const recent = [...sessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
          const active = summaries.filter((s) => s.prescription);
          const today = new Date().toISOString().slice(0, 10);
          const todayCount = sessions.filter((s) => s.date.slice(0, 10) === today).length;
          const nameOf = (patientId: string) =>
            summaries.find((p) => p.patient.id === patientId)?.patient.name ?? patientId;
          return (
            <>
              <PageHeader
                eyebrow={new Date().toLocaleDateString("en-GB", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
                title="Clinical overview"
                description={`Welcome back, ${physio.name}. Here is what needs your attention today.`}
                action={
                  <>
                    <DemoLabel />
                    <Link to="/clinic/patients" className={buttonVariants({ variant: "outline" })}>
                      <Users />
                      All patients
                    </Link>
                  </>
                }
              />

              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard
                  size="compact"
                  label="Total patients"
                  value={summaries.length}
                  detail={`${active.length} with active prescriptions`}
                  icon={<Users />}
                />
                <MetricCard
                  size="compact"
                  label="Active patients"
                  value={active.length}
                  detail={`${Math.round(active.reduce((sum, s) => sum + s.adherence, 0) / Math.max(1, active.length))}% mean repetition adherence`}
                  icon={<CheckCircle2 />}
                />
                <MetricCard
                  size="compact"
                  label="Recorded sessions"
                  value={sessions.length}
                  detail={`${sessions.filter((s) => Date.now() - new Date(s.date).getTime() < 7 * 86400000).length} in last 7 days · ${todayCount} today`}
                  icon={<Activity />}
                />
                <MetricCard
                  size="compact"
                  label="Pending coaching reviews"
                  value={pending.length}
                  detail={
                    attention.length
                      ? `${attention.length} ${attention.length === 1 ? "patient needs" : "patients need"} attention`
                      : "Drafts awaiting your decision"
                  }
                  icon={<ClipboardCheck />}
                />
              </div>

              <div className="mt-6 grid gap-6 xl:grid-cols-2">
                <section className="card-surface overflow-hidden" aria-labelledby="pending-title">
                  <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
                    <div>
                      <h2
                        id="pending-title"
                        className="flex items-center gap-2 text-lg font-semibold"
                      >
                        <ClipboardCheck className="size-5 text-role" aria-hidden="true" />
                        Pending coaching reviews
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        Nothing reaches a patient until you approve it.
                      </p>
                    </div>
                    <StatusBadge
                      tone={pending.length ? "warning" : "good"}
                      label={pending.length ? `${pending.length} waiting` : "All reviewed"}
                    />
                  </div>
                  {pending.length ? (
                    <ul className="divide-y divide-border">
                      {pending.map((s) => (
                        <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                          <Avatar name={nameOf(s.patientId)} />
                          <div className="min-w-[9rem] flex-1">
                            <p className="font-semibold">{nameOf(s.patientId)}</p>
                            <p className="text-sm text-muted-foreground">
                              {EXERCISE_LABELS[s.exercise]} ·{" "}
                              {formatDate(s.date, { day: "numeric", month: "short" })} · {s.id}
                            </p>
                          </div>
                          {s.insights.review.needsPhysioAttention ? (
                            <StatusBadge tone="danger" label="Risk flag" />
                          ) : null}
                          <Link
                            to="/clinic/sessions/$sessionId"
                            params={{ sessionId: s.id }}
                            className={buttonVariants({ variant: "secondary", size: "sm" })}
                            aria-label={`Review session for ${nameOf(s.patientId)}`}
                          >
                            Review
                            <ArrowRight className="size-4" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="p-5">
                      <EmptyState
                        title="No drafts waiting"
                        message="New AI-drafted coaching appears here after patients save sessions."
                      />
                    </div>
                  )}
                </section>

                <section className="card-surface overflow-hidden" aria-labelledby="attention-title">
                  <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
                    <div>
                      <h2
                        id="attention-title"
                        className="flex items-center gap-2 text-lg font-semibold"
                      >
                        <AlertTriangle className="size-5 text-warning" aria-hidden="true" />
                        Patients needing attention
                      </h2>
                      <p className="text-sm text-muted-foreground">Sorted by urgency.</p>
                    </div>
                  </div>
                  {attention.length ? (
                    <ul className="divide-y divide-border">
                      {attention.map((s) => (
                        <li key={s.patient.id}>
                          <Link
                            to="/clinic/patients/$patientId"
                            params={{ patientId: s.patient.id }}
                            className="group flex min-h-[4.75rem] items-center gap-3 px-5 py-3.5 transition-colors hover:bg-role-soft/45"
                          >
                            <Avatar
                              name={s.patient.name}
                              tone={s.urgency >= 3 ? "danger" : "warning"}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-heading">{s.patient.name}</p>
                              <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                                {s.urgency >= 3 ? (
                                  <StatusBadge tone="danger" label="High" />
                                ) : (
                                  <StatusBadge tone="warning" label="Check in" />
                                )}
                                <span className="truncate">{s.attention}</span>
                              </p>
                            </div>
                            <ArrowRight
                              className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-1 group-hover:text-role"
                              aria-hidden="true"
                            />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="p-5">
                      <EmptyState
                        title="No attention flags"
                        message="No patients currently have review flags or missed sessions."
                      />
                    </div>
                  )}
                </section>
              </div>

              <section className="card-surface mt-6 overflow-hidden" aria-labelledby="recent-title">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
                  <h2 id="recent-title" className="flex items-center gap-2 text-lg font-semibold">
                    <CalendarDays className="size-5 text-role" aria-hidden="true" />
                    Recent sessions
                  </h2>
                  <span className="text-sm text-muted-foreground">
                    Today’s activity: {todayCount} {todayCount === 1 ? "session" : "sessions"}{" "}
                    recorded
                  </span>
                </div>
                <div className="relative overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-[0.95rem]">
                    <caption className="sr-only">Most recently recorded sessions</caption>
                    <thead className="bg-surface-soft text-sm text-muted-foreground">
                      <tr>
                        {[
                          "Patient",
                          "Exercise",
                          "Date",
                          "Repetitions",
                          "Measured range",
                          "Coaching",
                          "",
                        ].map((h) => (
                          <th key={h} scope="col" className="px-5 py-3 font-medium">
                            {h || <span className="sr-only">Actions</span>}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {recent.map((s) => (
                        <tr key={s.id} className="hover:bg-surface-soft">
                          <td className="px-5 py-3 font-medium">{nameOf(s.patientId)}</td>
                          <td className="px-5 py-3">{EXERCISE_LABELS[s.exercise]}</td>
                          <td className="tabular px-5 py-3">
                            {formatDate(s.date, { day: "numeric", month: "short" })}
                          </td>
                          <td className="tabular px-5 py-3">{s.totalReps}</td>
                          <td className="tabular px-5 py-3">{s.meanRom}°</td>
                          <td className="px-5 py-3">
                            <StatusBadge
                              tone={
                                s.insights.coaching.status === "approved"
                                  ? "good"
                                  : s.insights.coaching.status === "rejected"
                                    ? "neutral"
                                    : "warning"
                              }
                              label={
                                s.insights.coaching.status === "approved"
                                  ? "Approved"
                                  : s.insights.coaching.status === "rejected"
                                    ? "Rejected"
                                    : "Pending"
                              }
                            />
                          </td>
                          <td className="px-5 py-2 text-right">
                            <Link
                              to="/clinic/sessions/$sessionId"
                              params={{ sessionId: s.id }}
                              className={buttonVariants({ variant: "link" })}
                              aria-label={`Open session ${s.id}`}
                            >
                              Open
                              <ArrowRight className="size-4" />
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          );
        }}
      </QueryState>
    </div>
  );
}
