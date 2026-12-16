"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { RoleGuard } from "@/components/layout/role-guard";
import { PageHeader } from "@/components/shared/page-header";
import {
  DashboardSkeleton,
  EmptyState,
  ErrorState,
} from "@/components/shared/state-views";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/providers/language-provider";
import type { CourseDetail } from "@/types/phase4";

export default function CourseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { token } = useAuth();
  const { t, fmtCurrency, fmtNumber, apiErrorMessage } = useLanguage();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ err: unknown } | null>(null);

  const loadCourse = useCallback(async () => {
    if (!token || !id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<CourseDetail>(`/courses/${id}`, { token });
      setCourse(res.data);
    } catch (err) {
      setError({ err });
    } finally {
      setLoading(false);
    }
  }, [token, id]);

  useEffect(() => {
    void loadCourse();
  }, [loadCourse]);

  return (
    <RoleGuard allowedRoles={["CENTER_OWNER", "ADMIN_STAFF"]}>
      <AppShell>
        {loading ? (
          <DashboardSkeleton />
        ) : error ? (
          <ErrorState
            message={apiErrorMessage(error.err, t.courses.loadDetailFailed)}
            onRetry={() => void loadCourse()}
          />
        ) : course ? (
          <div className="space-y-6">
            <PageHeader
              title={course.name}
              description={`${course.code} • ${course.category} • ${t.courses.durationMonths(fmtNumber(course.durationMonths))}`}
              actions={
                <Button variant="outline" asChild>
                  <Link href="/courses">
                    <ArrowLeft className="h-4 w-4" />
                    {t.courses.allCourses}
                  </Link>
                </Button>
              }
            />

            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <CardHeader>
                  <CardTitle>{t.courses.feeStructure}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {t.courses.monthlyTuition}
                    </span>
                    <span className="font-semibold">
                      {fmtCurrency(course.monthlyFee)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      {t.courses.admissionFee}
                    </span>
                    <span className="font-semibold">
                      {fmtCurrency(course.admissionFee)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">{t.common.status}</span>
                    <StatusBadge
                      status={course.isActive ? "ACTIVE" : "INACTIVE"}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle>{t.courses.courseOverview}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-slate-600">
                  {course.description || t.courses.noDescription}
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle>
                    {t.courses.associatedBatches(
                      fmtNumber(course.batches.length)
                    )}
                  </CardTitle>
                  <CardDescription>
                    {t.courses.associatedBatchesDesc}
                  </CardDescription>
                </CardHeader>
                {course.batches.length === 0 ? (
                  <CardContent>
                    <EmptyState
                      title={t.courses.noBatchesLinked}
                      description={t.courses.noBatchesLinkedDesc}
                    />
                  </CardContent>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>{t.courses.colBatch}</TableHead>
                        <TableHead>{t.courses.colTeacher}</TableHead>
                        <TableHead>{t.courses.colEnrolled}</TableHead>
                        <TableHead>{t.common.status}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {course.batches.map((b) => (
                        <TableRow key={b.id}>
                          <TableCell>
                            <Link
                              href={`/batches/${b.id}`}
                              className="font-medium text-indigo-600 hover:underline"
                            >
                              {b.name}
                            </Link>
                            <p className="text-xs text-slate-500">
                              {b.scheduleDays} ({b.startTime}–{b.endTime})
                            </p>
                          </TableCell>
                          <TableCell>
                            {b.teacher?.fullName || t.courses.unassigned}
                          </TableCell>
                          <TableCell>
                            {fmtNumber(b._count.studentBatches)}/
                            {fmtNumber(b.maxCapacity)}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={b.status} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>

              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle>
                    {t.courses.associatedStudents(
                      fmtNumber(course.primaryStudents.length)
                    )}
                  </CardTitle>
                  <CardDescription>
                    {t.courses.associatedStudentsDesc}
                  </CardDescription>
                </CardHeader>
                {course.primaryStudents.length === 0 ? (
                  <CardContent>
                    <EmptyState
                      title={t.courses.noStudentsTitle}
                      description={t.courses.noStudentsDesc}
                    />
                  </CardContent>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>{t.courses.colStudent}</TableHead>
                        <TableHead>{t.common.phone}</TableHead>
                        <TableHead>{t.common.status}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {course.primaryStudents.map((s) => (
                        <TableRow key={s.id}>
                          <TableCell>
                            <Link
                              href={`/students/${s.id}`}
                              className="font-medium text-indigo-600 hover:underline"
                            >
                              {s.fullName}
                            </Link>
                            <p className="font-mono text-xs text-slate-500">
                              {s.studentCode}
                            </p>
                          </TableCell>
                          <TableCell className="text-xs">{s.phone}</TableCell>
                          <TableCell>
                            <StatusBadge status={s.status} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </div>
          </div>
        ) : null}
      </AppShell>
    </RoleGuard>
  );
}
