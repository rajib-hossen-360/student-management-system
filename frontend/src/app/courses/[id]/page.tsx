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
import { apiFetch, ApiClientError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatCurrency } from "@/lib/formatters";
import type { CourseDetail } from "@/types/phase4";

export default function CourseDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { token } = useAuth();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadCourse = useCallback(async () => {
    if (!token || !id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<CourseDetail>(`/courses/${id}`, { token });
      setCourse(res.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Failed to load course"
      );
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
          <ErrorState message={error} onRetry={() => void loadCourse()} />
        ) : course ? (
          <div className="space-y-6">
            <PageHeader
              title={course.name}
              description={`${course.code} • ${course.category} • ${course.durationMonths} months`}
              actions={
                <Button variant="outline" asChild>
                  <Link href="/courses">
                    <ArrowLeft className="h-4 w-4" />
                    All Courses
                  </Link>
                </Button>
              }
            />

            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <CardHeader>
                  <CardTitle>Fee Structure</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Monthly Tuition</span>
                    <span className="font-semibold">
                      {formatCurrency(course.monthlyFee)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Admission Fee</span>
                    <span className="font-semibold">
                      {formatCurrency(course.admissionFee)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Status</span>
                    <StatusBadge
                      status={course.isActive ? "ACTIVE" : "INACTIVE"}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle>Course Overview</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-slate-600">
                  {course.description || "No description provided."}
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="overflow-hidden">
                <CardHeader>
                  <CardTitle>Associated Batches ({course.batches.length})</CardTitle>
                  <CardDescription>
                    Cohorts currently running under this course
                  </CardDescription>
                </CardHeader>
                {course.batches.length === 0 ? (
                  <CardContent>
                    <EmptyState
                      title="No batches linked"
                      description="Create a batch under this course to begin enrolling students."
                    />
                  </CardContent>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Batch</TableHead>
                        <TableHead>Teacher</TableHead>
                        <TableHead>Enrolled</TableHead>
                        <TableHead>Status</TableHead>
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
                          <TableCell>{b.teacher?.fullName || "—"}</TableCell>
                          <TableCell>
                            {b._count.studentBatches}/{b.maxCapacity}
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
                    Enrolled Students Preview ({course.primaryStudents.length})
                  </CardTitle>
                </CardHeader>
                {course.primaryStudents.length === 0 ? (
                  <CardContent>
                    <EmptyState
                      title="No students yet"
                      description="Students registered with this primary course will appear here."
                    />
                  </CardContent>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Student</TableHead>
                        <TableHead>Phone</TableHead>
                        <TableHead>Status</TableHead>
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
