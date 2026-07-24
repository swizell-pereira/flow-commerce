"use client";

import { useQuery } from "@tanstack/react-query";
import { RequireStaff } from "@/components/auth/route-guards";
import {
  EmptyBlock,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
} from "@/components/shared/page-chrome";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getErrorMessage } from "@/lib/api";
import { fetchList, formatDate, formatMoney } from "@/lib/format";
import type { Subscription } from "@/lib/types";

function SubscriptionsContent() {
  const list = useQuery({
    queryKey: ["subscriptions"],
    queryFn: () =>
      fetchList<Subscription>("/subscriptions", { page: 1, pageSize: 50 }),
  });

  return (
    <>
      <PageHeader
        title="Subscriptions"
        description="Active and historical memberships"
      />
      {list.isLoading ? <LoadingBlock /> : null}
      {list.isError ? (
        <ErrorBlock message={getErrorMessage(list.error)} />
      ) : null}
      {list.data && list.data.data.length === 0 ? (
        <EmptyBlock
          title="No subscriptions"
          description="Assign a plan to a customer from the API or a future checkout flow."
        />
      ) : null}
      {list.data && list.data.data.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Term</TableHead>
                <TableHead>Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.data.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-mono text-xs">
                    {s.customerId.slice(0, 8)}…
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{s.status}</Badge>
                  </TableCell>
                  <TableCell>
                    {formatDate(s.startDate)} → {formatDate(s.endDate)}
                  </TableCell>
                  <TableCell>
                    {formatMoney(s.amountPaid, s.currency)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
    </>
  );
}

export default function SubscriptionsPage() {
  return (
    <RequireStaff>
      <SubscriptionsContent />
    </RequireStaff>
  );
}
