import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CalendarCheck2,
  Clock3,
  Hand,
  LineChart as LineChartIcon,
  Mail,
  MessageSquareText,
  Play,
  Repeat,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EXERCISE_LABELS, getPatientMessages, getPatientSessions, getPrescription } from "@/api";
import { useAuth } from "@/components/auth";
import { PoseDiagram } from "@/components/pose-diagram";
import { rangeSummary } from "@/components/progress-charts";
import {
  Avatar,
  EmptyState,
  LoadingSkeleton,
  MetricCard,
  QueryState,
  StatusBadge,
  formatDate,
} from "@/components/shared";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useMockData } from "@/hooks/use-mock-data";
import { IMAGES } from "@/lib/images";
import { cn } from "@/lib/utils";

/** Number of distinct days with a recorded session in the last `days` days. No streaks, no penalties. */
function activeDays(dates: string[], days = 14) {
  const since = Date.now() - days * 86400000;
  return new Set(
    dates.filter((date) => new Date(date).getTime() >= since).map((date) => date.slice(0, 10)),
  ).size;
}

function timeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function PatientHomePage() {
  const auth = useAuth();
  const [chartWindow, setChartWindow] = useState<"recent" | "all">("all");
  const query = useMockData(async () => {
    const [prescription, sessions, messages] = await Promise.all([
      getPrescription(auth.userId),
      getPatientSessions(auth.userId),
      getPatientMessages(auth.userId),
    ]);
    return { prescription, sessions, messages };
  }, [auth.userId]);
  const firstName = auth.name.split(" ")[0] ?? auth.name;

  return (
    <div className="page-enter space-y-6 lg:space-y-8">
      {/* Page title and compact profile */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] font-bold tracking-tight text-heading sm:text-[2.125rem]">
            {timeGreeting()}, {firstName}
          </h1>
          <p className="mt-1.5 text-base leading-7 text-muted-foreground sm:text-lg">
            Let’s take your next step towards better movement.
          </p>
        </div>
        <div className="hidden items-center gap-3 rounded-2xl border border-border bg-card px-4 py-2.5 shadow-[var(--shadow-card)] sm:flex">
          <Avatar name={auth.name} className="size-9 text-xs" />
          <div className="leading-tight">
            <p className="text-sm font-semibold text-heading">{auth.name}</p>
            <p className="tabular text-xs text-muted-foreground">Patient ID · {auth.userId}</p>
          </div>
        </div>
      </header>

      <QueryState query={query} loading={<LoadingSkeleton rows={3} />}>
        {({ prescription, sessions, messages }) => {
          const latest = sessions[0];
          const recentDays = activeDays(sessions.map((session) => session.date));
          const message = messages[0];
          const sortedSessions = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
          const filteredSessions =
            chartWindow === "recent" ? sortedSessions.slice(-4) : sortedSessions;
          const chartPoints = filteredSessions.map((s) => ({
            date: new Date(s.date).toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
            rom: s.meanRom,
          }));
          const targetRom = prescription?.targetRom ?? 120;

          return (
            <div className="space-y-6 lg:space-y-8">
              {/* Primary action card first on mobile so Start exercise is immediately reachable */}
              <div className="grid gap-6 lg:grid-cols-12">
                {!prescription ? (
                  <div className="lg:col-span-8">
                    <EmptyState
                      icon={<Clock3 />}
                      title="Your physiotherapist is preparing your exercise"
                      message="There’s nothing you need to do yet. When your physiotherapist adds your first exercise, it will appear here with clear instructions."
                      action={
                        <Link
                          to="/patient/settings"
                          className={buttonVariants({ variant: "outline" })}
                        >
                          Adjust reading and display settings
                        </Link>
                      }
                    />
                  </div>
                ) : (
                  <Card variant="primary-action" className="overflow-hidden lg:col-span-8">
                    <section aria-labelledby="today-exercise">
                      <div className="grid md:grid-cols-[minmax(0,1fr)_16.5rem]">
                        <div className="flex flex-col justify-between p-5 sm:p-7">
                          <div>
                            <span className="inline-flex items-center gap-2 rounded-full bg-card/90 px-3 py-1 text-xs font-semibold text-role ring-1 ring-role/15">
                              <span className="size-1.5 rounded-full bg-role" aria-hidden="true" />
                              Today’s prescribed exercise
                            </span>
                            <h2
                              id="today-exercise"
                              className="mt-3 text-[1.5rem] font-bold tracking-tight text-heading sm:text-[1.875rem]"
                            >
                              {EXERCISE_LABELS[prescription.exercise]}
                            </h2>
                            <dl className="mt-5 grid max-w-md grid-cols-2 gap-3">
                              <div className="rounded-xl border border-border bg-card/95 p-3.5 shadow-xs">
                                <dt className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
                                  <Repeat className="size-4 text-role" aria-hidden="true" />
                                  Repetitions
                                </dt>
                                <dd className="tabular mt-1 text-2xl font-bold text-heading">
                                  {prescription.targetReps}
                                </dd>
                              </div>
                              <div className="rounded-xl border border-border bg-card/95 p-3.5 shadow-xs">
                                <dt className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
                                  <Target className="size-4 text-role" aria-hidden="true" />
                                  Target range
                                </dt>
                                <dd className="tabular mt-1 text-2xl font-bold text-heading">
                                  {prescription.targetRom}°
                                </dd>
                              </div>
                            </dl>
                            {prescription.notes ? (
                              <div className="mt-5 rounded-xl border border-border/80 border-l-4 border-l-role bg-card/90 px-4 py-3">
                                <p className="text-sm font-semibold text-heading">
                                  Instructions from your physiotherapist
                                </p>
                                <p className="mt-1 text-[0.95rem] leading-6 text-foreground">
                                  {prescription.notes}
                                </p>
                              </div>
                            ) : null}
                          </div>

                          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
                            <Link
                              to="/patient/setup"
                              className={buttonVariants({
                                size: "lg",
                                className: "group w-full sm:w-auto sm:min-w-56",
                              })}
                            >
                              <Play
                                fill="currentColor"
                                className="size-4 transition-transform duration-200 group-hover:scale-110"
                              />
                              Start exercise
                            </Link>
                            <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                              <Hand className="size-4 shrink-0 text-warning" aria-hidden="true" />
                              Stop at any time if you feel pain.
                            </p>
                          </div>
                        </div>

                        <div className="grid place-items-center border-t border-border/70 bg-card/65 p-5 md:border-l md:border-t-0">
                          <PoseDiagram
                            exercise={prescription.exercise}
                            target={prescription.targetRom}
                            background={false}
                            className="max-w-[11rem] sm:max-w-[14rem]"
                          />
                        </div>
                      </div>
                    </section>
                  </Card>
                )}

                {/* Calm home rehabilitation welcome banner */}
                <Card className="hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-role-soft via-card to-surface-soft md:flex lg:col-span-4">
                  <div className="p-5 sm:p-6">
                    <p className="text-xs font-semibold uppercase tracking-wide text-role">
                      Home physiotherapy
                    </p>
                    <h2 className="mt-1.5 text-lg font-bold tracking-tight text-heading">
                      Move at a comfortable pace
                    </h2>
                    <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                      Your physiotherapist reviews every saved session and guides your plan step by
                      step.
                    </p>
                  </div>
                  <div className="px-4 pb-4">
                    <div className="overflow-hidden rounded-2xl border border-border bg-card">
                      <img
                        src={IMAGES.patientHome.src}
                        alt={IMAGES.patientHome.alt}
                        width={IMAGES.patientHome.width}
                        height={IMAGES.patientHome.height}
                        loading="lazy"
                        className="aspect-[16/10] w-full object-cover object-center"
                      />
                    </div>
                  </div>
                </Card>
              </div>

              {/* Three progress overview metric cards */}
              <section aria-labelledby="progress-overview">
                <div className="mb-4 flex items-end justify-between gap-3">
                  <h2
                    id="progress-overview"
                    className="text-[1.375rem] font-semibold tracking-tight text-heading"
                  >
                    Progress overview
                  </h2>
                  <Link
                    to="/patient/progress"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-[0.95rem] font-semibold text-role transition-colors hover:bg-role-soft"
                  >
                    See full progress
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                </div>
                <div className="grid gap-5 sm:grid-cols-3">
                  <MetricCard
                    label="Sessions completed"
                    value={sessions.length}
                    detail={
                      sessions.length
                        ? `Last session on ${formatDate(sessions[0]!.date, { day: "numeric", month: "long" })}`
                        : "Your first session will appear here."
                    }
                    icon={<CalendarCheck2 />}
                  />
                  <MetricCard
                    label="Latest measured movement range"
                    value={latest ? `${latest.meanRom}°` : "—"}
                    detail={
                      latest
                        ? prescription
                          ? `Prescribed target is ${prescription.targetRom}°`
                          : "Measured movement"
                        : "Measured after your first session."
                    }
                    icon={<TrendingUp />}
                  />
                  <MetricCard
                    label="Exercise consistency"
                    value={`${recentDays} ${recentDays === 1 ? "day" : "days"}`}
                    detail="Active days in the last 2 weeks. Rest days are part of recovery."
                    icon={<Repeat />}
                  />
                </div>
              </section>

              {/* Progress chart + Approved physiotherapist message */}
              <div className="grid gap-6 lg:grid-cols-12">
                <Card className="p-5 sm:p-6 lg:col-span-7">
                  <section aria-labelledby="home-chart-title">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2
                          id="home-chart-title"
                          className="flex items-center gap-2 text-lg font-semibold text-heading"
                        >
                          <LineChartIcon className="size-5 text-role" aria-hidden="true" />
                          Measured movement range
                        </h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Average degrees per session against your prescribed target.
                        </p>
                      </div>
                      {sessions.length > 4 ? (
                        <div
                          className="inline-flex rounded-xl border border-border bg-surface-soft p-1"
                          role="group"
                          aria-label="Chart date range"
                        >
                          {(
                            [
                              { id: "recent", label: "Last 4" },
                              { id: "all", label: "All sessions" },
                            ] as const
                          ).map((option) => (
                            <button
                              key={option.id}
                              type="button"
                              onClick={() => setChartWindow(option.id)}
                              className={cn(
                                "min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors",
                                chartWindow === option.id
                                  ? "bg-card text-role shadow-xs"
                                  : "text-muted-foreground hover:text-heading",
                              )}
                            >
                              {option.label}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    {chartPoints.length ? (
                      <>
                        <div className="mt-5 h-60" aria-hidden="true">
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart
                              data={chartPoints}
                              margin={{ top: 10, right: 14, left: -10, bottom: 0 }}
                            >
                              <CartesianGrid
                                stroke="var(--color-border)"
                                strokeDasharray="3 5"
                                vertical={false}
                              />
                              <XAxis
                                dataKey="date"
                                tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }}
                                tickLine={false}
                                axisLine={{ stroke: "var(--color-border)" }}
                              />
                              <YAxis
                                domain={[0, 180]}
                                ticks={[0, 45, 90, 135, 180]}
                                unit="°"
                                tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }}
                                tickLine={false}
                                axisLine={false}
                              />
                              <Tooltip
                                contentStyle={{
                                  background: "var(--color-card)",
                                  border: "1px solid var(--color-border)",
                                  borderRadius: 12,
                                  fontSize: 13,
                                  boxShadow: "var(--shadow-card)",
                                }}
                                formatter={(value) => [`${value}°`, "Measured range"]}
                              />
                              <ReferenceLine
                                y={targetRom}
                                stroke="var(--navy)"
                                strokeDasharray="6 5"
                                strokeWidth={1.5}
                                label={{
                                  value: `Target ${targetRom}°`,
                                  position: "insideTopRight",
                                  fill: "var(--navy)",
                                  fontSize: 12,
                                }}
                              />
                              <Line
                                type="monotone"
                                dataKey="rom"
                                name="Measured range (°)"
                                stroke="var(--color-role)"
                                strokeWidth={3}
                                dot={{ r: 4, fill: "var(--color-card)", strokeWidth: 2.5 }}
                                activeDot={{ r: 6 }}
                              />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                        <p className="mt-3 text-sm leading-6 text-muted-foreground">
                          <span className="font-semibold text-heading">Summary: </span>
                          {rangeSummary(filteredSessions, targetRom, "patient")}
                        </p>
                      </>
                    ) : (
                      <p className="mt-6 rounded-xl bg-surface-soft p-5 text-sm leading-6 text-muted-foreground">
                        Complete and save your first session to see your measured range over time.
                      </p>
                    )}
                  </section>
                </Card>

                <Card className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-5">
                  <section aria-labelledby="latest-message" className="flex h-full flex-col">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2
                        id="latest-message"
                        className="flex items-center gap-2 text-lg font-semibold text-heading"
                      >
                        <MessageSquareText className="size-5 text-role" aria-hidden="true" />
                        Physiotherapist messages
                      </h2>
                      {message && !message.read ? (
                        <StatusBadge
                          tone="brand"
                          label="New message"
                          icon={<Mail className="size-3.5" aria-hidden="true" />}
                        />
                      ) : null}
                    </div>
                    {message ? (
                      <>
                        <div className="mt-5 flex items-start gap-3.5 rounded-2xl border border-border/80 bg-surface-soft p-4">
                          <Avatar name={message.physioName} />
                          <div className="min-w-0">
                            <p className="font-semibold text-heading">{message.physioName}</p>
                            <p className="text-sm text-muted-foreground">
                              {formatDate(message.createdAt, {
                                day: "numeric",
                                month: "long",
                                year: "numeric",
                              })}
                            </p>
                            <p className="mt-3 line-clamp-4 text-[0.98rem] leading-7 text-foreground">
                              {message.message}
                            </p>
                          </div>
                        </div>
                        <div className="mt-5 flex items-center justify-between gap-3 pt-2">
                          <span className="text-xs font-medium text-muted-foreground">
                            Approved by your physiotherapist
                          </span>
                          <Link
                            to="/patient/messages"
                            className={buttonVariants({ variant: "secondary", size: "sm" })}
                          >
                            Read message
                            <ArrowRight className="size-4" />
                          </Link>
                        </div>
                      </>
                    ) : (
                      <p className="mt-5 rounded-xl bg-surface-soft p-5 text-[0.95rem] leading-7 text-muted-foreground">
                        No messages yet. After your physiotherapist reviews a session, their
                        approved guidance will appear here.
                      </p>
                    )}
                  </section>
                </Card>
              </div>
            </div>
          );
        }}
      </QueryState>
    </div>
  );
}
