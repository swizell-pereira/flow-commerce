"use client";

import { useQuery } from "@tanstack/react-query";
import { RequireStaff } from "@/components/auth/route-guards";
import {
  ErrorBlock,
  LoadingBlock,
  PageHeader,
} from "@/components/shared/page-chrome";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getErrorMessage } from "@/lib/api";
import { fetchOne, formatMoney } from "@/lib/format";
import type { DashboardOverview } from "@/lib/types";

function Stat({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-2xl font-semibold tracking-tight">{value}</p>
      </CardContent>
    </Card>
  );
}

function DashboardContent() {
  const query = useQuery({
    queryKey: ["dashboard", "overview"],
    queryFn: () => fetchOne<DashboardOverview>("/dashboard/overview"),
  });

  if (query.isLoading) return <LoadingBlock />;
  if (query.isError) return <ErrorBlock message={getErrorMessage(query.error)} />;
  if (!query.data) return null;

  const d = query.data;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`Overview in ${d.timezone}`}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Active customers" value={d.activeCustomers} />
        <Stat label="Active subscriptions" value={d.activeSubscriptions} />
        <Stat
          label="Monthly revenue"
          value={formatMoney(d.monthlyRevenue)}
        />
        <Stat label="Today’s check-ins" value={d.todaysCheckIns} />
        <Stat label="Inside now" value={d.membersCurrentlyInside} />
        <Stat
          label="Avg daily attendance"
          value={d.averageDailyAttendance.toFixed(1)}
        />
        <Stat label="Active plans" value={d.activeMembershipPlans} />
        <Stat
          label="Outstanding invoices"
          value={`${d.outstandingInvoices} (${formatMoney(d.outstandingInvoiceAmount)})`}
        />
      </div>
    </>
  );
}

export default function DashboardPage() {
  return (
    <RequireStaff>
      <DashboardContent />
    </RequireStaff>
  );
}
