"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { RequireStaff } from "@/components/auth/route-guards";
import {
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
} from "@/components/shared/page-chrome";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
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
import { getErrorMessage } from "@/lib/api";
import { fetchOne, formatDateTime, postOne } from "@/lib/format";
import type { AttendanceRecord } from "@/lib/types";

interface TodaySnapshot {
  currentlyInside: AttendanceRecord[];
  todaysVisits: AttendanceRecord[];
  todaysDenials: AttendanceRecord[];
}

const checkInSchema = z.object({
  customerId: z.string().uuid("Enter a valid customer UUID"),
});

type CheckInValues = z.infer<typeof checkInSchema>;

function AttendanceTable({
  rows,
  empty,
}: {
  rows: AttendanceRecord[];
  empty: string;
}) {
  if (rows.length === 0) return <EmptyBlock title={empty} />;
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Customer</TableHead>
            <TableHead>Check-in</TableHead>
            <TableHead>Check-out</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((a) => (
            <TableRow key={a.id}>
              <TableCell className="font-mono text-xs">
                {a.customerId.slice(0, 8)}…
              </TableCell>
              <TableCell>{formatDateTime(a.checkInTime)}</TableCell>
              <TableCell>{formatDateTime(a.checkOutTime)}</TableCell>
              <TableCell>
                <Badge variant="secondary">{a.accessStatus}</Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function AttendanceContent() {
  const queryClient = useQueryClient();
  const form = useForm<CheckInValues>({
    resolver: zodResolver(checkInSchema),
    defaultValues: { customerId: "" },
  });
  const [formError, setFormError] = useState<string | null>(null);

  const today = useQuery({
    queryKey: ["attendance", "today"],
    queryFn: () => fetchOne<TodaySnapshot>("/attendance/today"),
  });

  const checkIn = useMutation({
    mutationFn: (body: CheckInValues) =>
      postOne<AttendanceRecord>("/attendance/check-in", body),
    onSuccess: async () => {
      form.reset();
      setFormError(null);
      await queryClient.invalidateQueries({ queryKey: ["attendance"] });
    },
    onError: (err) => setFormError(getErrorMessage(err)),
  });

  return (
    <>
      <PageHeader
        title="Attendance"
        description="Front-desk check-in and today’s floor activity"
      />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-base">Check in</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={form.handleSubmit((values) => checkIn.mutate(values))}
          >
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="customerId">Customer ID</Label>
              <Input
                id="customerId"
                placeholder="UUID from customer profile"
                {...form.register("customerId")}
              />
              {form.formState.errors.customerId ? (
                <p className="text-xs text-destructive">
                  {form.formState.errors.customerId.message}
                </p>
              ) : null}
            </div>
            <Button type="submit" disabled={checkIn.isPending}>
              {checkIn.isPending ? "Checking in…" : "Check in"}
            </Button>
          </form>
          {formError ? (
            <p className="mt-3 text-sm text-destructive">{formError}</p>
          ) : null}
        </CardContent>
      </Card>

      {today.isLoading ? <LoadingBlock /> : null}
      {today.isError ? (
        <ErrorBlock message={getErrorMessage(today.error)} />
      ) : null}
      {today.data ? (
        <div className="space-y-6">
          <section>
            <h2 className="mb-3 text-sm font-medium text-muted-foreground">
              Currently inside ({today.data.currentlyInside.length})
            </h2>
            <AttendanceTable
              rows={today.data.currentlyInside}
              empty="Nobody is checked in right now"
            />
          </section>
          <section>
            <h2 className="mb-3 text-sm font-medium text-muted-foreground">
              Today’s visits ({today.data.todaysVisits.length})
            </h2>
            <AttendanceTable
              rows={today.data.todaysVisits}
              empty="No visits recorded today"
            />
          </section>
        </div>
      ) : null}
    </>
  );
}

export default function AttendancePage() {
  return (
    <RequireStaff>
      <AttendanceContent />
    </RequireStaff>
  );
}
