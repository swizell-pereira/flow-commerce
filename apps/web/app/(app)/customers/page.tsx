"use client";

import Link from "next/link";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getErrorMessage } from "@/lib/api";
import { fetchList, formatDate, postOne } from "@/lib/format";
import type { Customer } from "@/lib/types";

const createSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  email: z.email(),
  phone: z.string().optional(),
});

type CreateValues = z.infer<typeof createSchema>;

function CustomersContent() {
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const queryClient = useQueryClient();
  const form = useForm<CreateValues>({
    resolver: zodResolver(createSchema),
    defaultValues: { firstName: "", lastName: "", email: "", phone: "" },
  });

  const list = useQuery({
    queryKey: ["customers", search],
    queryFn: () =>
      fetchList<Customer>("/customers", {
        page: 1,
        pageSize: 50,
        search: search || undefined,
      }),
  });

  const create = useMutation({
    mutationFn: (body: CreateValues) =>
      postOne<Customer>("/customers", {
        firstName: body.firstName,
        lastName: body.lastName,
        email: body.email,
        ...(body.phone?.trim() ? { phone: body.phone.trim() } : {}),
      }),
    onSuccess: async () => {
      setShowForm(false);
      form.reset();
      await queryClient.invalidateQueries({ queryKey: ["customers"] });
    },
  });

  return (
    <>
      <PageHeader
        title="Customers"
        description="Members of your gym"
        actions={
          <Button size="sm" onClick={() => setShowForm((v) => !v)}>
            {showForm ? "Cancel" : "Add customer"}
          </Button>
        }
      />

      {showForm ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-base">New customer</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={form.handleSubmit((values) => create.mutate(values))}
            >
              {(
                [
                  ["firstName", "First name"],
                  ["lastName", "Last name"],
                  ["email", "Email"],
                  ["phone", "Phone"],
                ] as const
              ).map(([name, label]) => (
                <div key={name} className="space-y-1.5">
                  <Label htmlFor={name}>{label}</Label>
                  <Input id={name} {...form.register(name)} />
                </div>
              ))}
              {create.isError ? (
                <p className="sm:col-span-2 text-sm text-destructive">
                  {getErrorMessage(create.error)}
                </p>
              ) : null}
              <div className="sm:col-span-2">
                <Button type="submit" disabled={create.isPending}>
                  {create.isPending ? "Saving…" : "Save customer"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div className="mb-4">
        <Input
          placeholder="Search by name or email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-sm"
        />
      </div>

      {list.isLoading ? <LoadingBlock /> : null}
      {list.isError ? (
        <ErrorBlock message={getErrorMessage(list.error)} />
      ) : null}
      {list.data && list.data.data.length === 0 ? (
        <EmptyBlock
          title="No customers yet"
          description="Add your first member to get started."
        />
      ) : null}
      {list.data && list.data.data.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Joined</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.data.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link
                      href={`/customers/${c.id}`}
                      className="font-medium text-primary underline-offset-4 hover:underline"
                    >
                      {c.firstName} {c.lastName}
                    </Link>
                  </TableCell>
                  <TableCell>{c.email}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{c.status}</Badge>
                  </TableCell>
                  <TableCell>{formatDate(c.joinedAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
    </>
  );
}

export default function CustomersPage() {
  return (
    <RequireStaff>
      <CustomersContent />
    </RequireStaff>
  );
}
