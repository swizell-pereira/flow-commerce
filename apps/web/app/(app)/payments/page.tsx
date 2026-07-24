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
import { fetchList, formatDateTime, formatMoney } from "@/lib/format";
import type { Payment } from "@/lib/types";

function PaymentsContent() {
  const list = useQuery({
    queryKey: ["payments"],
    queryFn: () => fetchList<Payment>("/payments", { page: 1, pageSize: 50 }),
  });

  return (
    <>
      <PageHeader title="Payments" description="Collected and refunded amounts" />
      {list.isLoading ? <LoadingBlock /> : null}
      {list.isError ? (
        <ErrorBlock message={getErrorMessage(list.error)} />
      ) : null}
      {list.data && list.data.data.length === 0 ? (
        <EmptyBlock title="No payments yet" />
      ) : null}
      {list.data && list.data.data.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.data.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    {formatDateTime(p.paidAt ?? p.createdAt)}
                  </TableCell>
                  <TableCell>{p.paymentMethod}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{p.status}</Badge>
                  </TableCell>
                  <TableCell>
                    {formatMoney(p.totalAmount, p.currency)}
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

export default function PaymentsPage() {
  return (
    <RequireStaff>
      <PaymentsContent />
    </RequireStaff>
  );
}
