"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { RequireStaff } from "@/components/auth/route-guards";
import {
  ErrorBlock,
  LoadingBlock,
  PageHeader,
} from "@/components/shared/page-chrome";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getErrorMessage } from "@/lib/api";
import { fetchOne, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Customer } from "@/lib/types";

function CustomerDetailContent() {
  const params = useParams<{ id: string }>();
  const query = useQuery({
    queryKey: ["customers", params.id],
    queryFn: () => fetchOne<Customer>(`/customers/${params.id}`),
    enabled: Boolean(params.id),
  });

  if (query.isLoading) return <LoadingBlock />;
  if (query.isError) return <ErrorBlock message={getErrorMessage(query.error)} />;
  if (!query.data) return null;

  const c = query.data;

  return (
    <>
      <PageHeader
        title={`${c.firstName} ${c.lastName}`}
        description={c.email}
        actions={
          <Link
            href="/customers"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
          >
            Back
          </Link>
        }
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Profile</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 text-sm">
          <div>
            <p className="text-muted-foreground">Status</p>
            <Badge variant="secondary" className="mt-1">
              {c.status}
            </Badge>
          </div>
          <div>
            <p className="text-muted-foreground">Phone</p>
            <p className="mt-1 font-medium">{c.phone || "—"}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Joined</p>
            <p className="mt-1 font-medium">{formatDate(c.joinedAt)}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Customer ID</p>
            <p className="mt-1 font-mono text-xs">{c.id}</p>
          </div>
        </CardContent>
      </Card>
    </>
  );
}

export default function CustomerDetailPage() {
  return (
    <RequireStaff>
      <CustomerDetailContent />
    </RequireStaff>
  );
}
