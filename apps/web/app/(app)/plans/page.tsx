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
import { fetchList, formatMoney, postOne } from "@/lib/format";
import type { MembershipPlan } from "@/lib/types";

const createSchema = z.object({
  name: z.string().min(2),
  duration: z.number().int().min(1),
  durationUnit: z.enum(["DAY", "WEEK", "MONTH", "YEAR"]),
  price: z.number().min(0),
  currency: z.string().length(3),
});

type CreateValues = z.infer<typeof createSchema>;

function PlansContent() {
  const [showForm, setShowForm] = useState(false);
  const queryClient = useQueryClient();
  const form = useForm<CreateValues>({
    resolver: zodResolver(createSchema),
    defaultValues: {
      name: "",
      duration: 1,
      durationUnit: "MONTH",
      price: 999,
      currency: "INR",
    },
  });

  const list = useQuery({
    queryKey: ["membership-plans"],
    queryFn: () =>
      fetchList<MembershipPlan>("/membership-plans", {
        page: 1,
        pageSize: 50,
      }),
  });

  const create = useMutation({
    mutationFn: (body: CreateValues) =>
      postOne<MembershipPlan>("/membership-plans", body),
    onSuccess: async () => {
      setShowForm(false);
      form.reset({
        name: "",
        duration: 1,
        durationUnit: "MONTH",
        price: 999,
        currency: "INR",
      });
      await queryClient.invalidateQueries({ queryKey: ["membership-plans"] });
    },
  });

  return (
    <>
      <PageHeader
        title="Membership plans"
        description="Pricing and duration packages"
        actions={
          <Button size="sm" onClick={() => setShowForm((v) => !v)}>
            {showForm ? "Cancel" : "Add plan"}
          </Button>
        }
      />

      {showForm ? (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-base">New plan</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={form.handleSubmit((values) => create.mutate(values))}
            >
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="name">Name</Label>
                <Input id="name" {...form.register("name")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="duration">Duration</Label>
                <Input
                  id="duration"
                  type="number"
                  min={1}
                  {...form.register("duration", { valueAsNumber: true })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="durationUnit">Unit</Label>
                <select
                  id="durationUnit"
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm"
                  {...form.register("durationUnit")}
                >
                  <option value="DAY">Day</option>
                  <option value="WEEK">Week</option>
                  <option value="MONTH">Month</option>
                  <option value="YEAR">Year</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="price">Price</Label>
                <Input
                  id="price"
                  type="number"
                  min={0}
                  step="0.01"
                  {...form.register("price", { valueAsNumber: true })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="currency">Currency</Label>
                <Input id="currency" {...form.register("currency")} />
              </div>
              {create.isError ? (
                <p className="sm:col-span-2 text-sm text-destructive">
                  {getErrorMessage(create.error)}
                </p>
              ) : null}
              <div className="sm:col-span-2">
                <Button type="submit" disabled={create.isPending}>
                  {create.isPending ? "Saving…" : "Save plan"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {list.isLoading ? <LoadingBlock /> : null}
      {list.isError ? (
        <ErrorBlock message={getErrorMessage(list.error)} />
      ) : null}
      {list.data && list.data.data.length === 0 ? (
        <EmptyBlock title="No plans yet" description="Create a membership package." />
      ) : null}
      {list.data && list.data.data.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Price</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.data.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell>
                    {p.duration} {p.durationUnit.toLowerCase()}
                    {p.duration > 1 ? "s" : ""}
                  </TableCell>
                  <TableCell>{formatMoney(p.price, p.currency)}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{p.status}</Badge>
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

export default function PlansPage() {
  return (
    <RequireStaff>
      <PlansContent />
    </RequireStaff>
  );
}
