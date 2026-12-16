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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { formatDate } from "@/lib/formatters";
import type { TeacherDetail } from "@/types/phase4";

export default function TeacherProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { token } = useAuth();
  const [teacher, setTeacher] = useState<TeacherDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTeacher = useCallback(async () => {
    if (!token || !id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<TeacherDetail>(`/teachers/${id}`, { token });
      setTeacher(res.data);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Failed to load teacher"
      );
    } finally {
      setLoading(false);
    }
  }, [token, id]);

  useEffect(() => {
    void loadTeacher();
  }, [loadTeacher]);

  return (
    <RoleGuard allowedRoles={["CENTER_OWNER", "ADMIN_STAFF", "TEACHER"]}>
      <AppShell>
        {loading ? (
          <DashboardSkeleton />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadTeacher()} />
        ) : teacher ? (
          <div className="space-y-6">
            <PageHeader
              title={teacher.fullName}
              description={`${teacher.employeeCode} • ${teacher.qualification}`}
              actions={
                <Button variant="outline" asChild>
                  <Link href="/teachers">
                    <ArrowLeft className="h-4 w-4" />
                    All Teachers
                  </Link>
                </Button>
              }
            />

            <div className="grid gap-6 lg:grid-cols-3">
              <Card>
                <CardHeader>
                  <CardTitle>Faculty Details</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Status</span>
                    <StatusBadge status={teacher.status} />
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Phone</span>
                    <span className="font-medium">{teacher.phone}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Email</span>
                    <span className="font-medium">{teacher.email || "—"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Joined</span>
                    <span className="font-medium">
                      {formatDate(teacher.joinDate)}
                    </span>
                  </div>
                  <div className="pt-1">
                    <p className="mb-1.5 text-xs font-medium text-slate-500">
                      Subjects
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {teacher.subjects.map((s) => (
                        <Badge key={s}>{s}</Badge>
                      ))}
                    </div>
                  </div>
                  {teacher.bio ? (
                    <p className="pt-2 text-xs text-slate-600">{teacher.bio}</p>
                  ) : null}
                </CardContent>
              </Card>

              <Card className="lg:col-span-2 overflow-hidden">
                <CardHeader>
                  <CardTitle>
                    Assigned Batches ({teacher.batches.length})
                  </CardTitle>
                </CardHeader>
                {teacher.batches.length === 0 ? (
                  <CardContent>
                    <EmptyState
                      title="No primary batches assigned"
                      description="Assign this teacher as lead faculty on a batch."
                    />
                  </CardContent>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="hover:bg-transparent">
                        <TableHead>Batch</TableHead>
                        <TableHead>Course</TableHead>
                        <TableHead>Schedule</TableHead>
                        <TableHead>Students</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {teacher.batches.map((b) => (
                        <TableRow key={b.id}>
                          <TableCell>
                            <Link
                              href={`/batches/${b.id}`}
                              className="font-medium text-indigo-600 hover:underline"
                            >
                              {b.name}
                            </Link>
                            <p className="font-mono text-xs text-slate-500">
                              {b.code}
                            </p>
                          </TableCell>
                          <TableCell>{b.course.name}</TableCell>
                          <TableCell className="text-xs">
                            {b.scheduleDays} ({b.startTime}–{b.endTime})
                          </TableCell>
                          <TableCell>{b._count.studentBatches}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </Card>
            </div>

            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle>Weekly Class Routine</CardTitle>
              </CardHeader>
              {teacher.classRoutines.length === 0 ? (
                <CardContent>
                  <EmptyState
                    title="No routine slots scheduled"
                    description="Class routine entries assigned to this teacher will appear here."
                  />
                </CardContent>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Day</TableHead>
                      <TableHead>Time</TableHead>
                      <TableHead>Batch</TableHead>
                      <TableHead>Subject</TableHead>
                      <TableHead>Room</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {teacher.classRoutines.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">
                          {r.dayOfWeek}
                        </TableCell>
                        <TableCell>
                          {r.startTime}–{r.endTime}
                        </TableCell>
                        <TableCell>{r.batch.name}</TableCell>
                        <TableCell>{r.subject}</TableCell>
                        <TableCell>{r.room || "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          </div>
        ) : null}
      </AppShell>
    </RoleGuard>
  );
}
