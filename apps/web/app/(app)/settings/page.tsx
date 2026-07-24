"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { RequireStaff } from "@/components/auth/route-guards";
import {
  ErrorBlock,
  LoadingBlock,
  PageHeader,
} from "@/components/shared/page-chrome";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getErrorMessage } from "@/lib/api";
import { fetchOne, patchOne } from "@/lib/format";
import type { Tenant } from "@/lib/types";
import { useAuth } from "@/components/providers/auth-provider";

const schema = z.object({
  businessName: z.string().min(2),
  email: z.email(),
  phone: z.string().optional(),
  address: z.string().optional(),
  timezone: z.string().min(1),
  currency: z.string().length(3),
});

type FormValues = z.infer<typeof schema>;

function SettingsContent() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const canEdit = user?.role === "OWNER" || user?.role === "ADMIN";

  const tenant = useQuery({
    queryKey: ["tenants", "me"],
    queryFn: () => fetchOne<Tenant>("/tenants/me"),
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      businessName: "",
      email: "",
      phone: "",
      address: "",
      timezone: "Asia/Kolkata",
      currency: "INR",
    },
  });

  useEffect(() => {
    if (!tenant.data) return;
    form.reset({
      businessName: tenant.data.name,
      email: tenant.data.email,
      phone: tenant.data.phone ?? "",
      address: tenant.data.address ?? "",
      timezone: tenant.data.timezone,
      currency: tenant.data.currency,
    });
  }, [tenant.data, form]);

  const save = useMutation({
    mutationFn: (body: FormValues) =>
      patchOne<Tenant>("/tenants/me", {
        businessName: body.businessName,
        email: body.email,
        timezone: body.timezone,
        currency: body.currency,
        ...(body.phone?.trim() ? { phone: body.phone.trim() } : {}),
        ...(body.address?.trim() ? { address: body.address.trim() } : {}),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["tenants", "me"] });
    },
  });

  if (tenant.isLoading) return <LoadingBlock />;
  if (tenant.isError) {
    return <ErrorBlock message={getErrorMessage(tenant.error)} />;
  }

  return (
    <>
      <PageHeader
        title="Settings"
        description="Tenant profile for this gym workspace"
      />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Business profile</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid max-w-xl gap-3"
            onSubmit={form.handleSubmit((values) => save.mutate(values))}
          >
            {(
              [
                ["businessName", "Business name"],
                ["email", "Email"],
                ["phone", "Phone"],
                ["address", "Address"],
                ["timezone", "Timezone"],
                ["currency", "Currency"],
              ] as const
            ).map(([name, label]) => (
              <div key={name} className="space-y-1.5">
                <Label htmlFor={name}>{label}</Label>
                <Input
                  id={name}
                  disabled={!canEdit}
                  {...form.register(name)}
                />
              </div>
            ))}
            {save.isError ? (
              <p className="text-sm text-destructive">
                {getErrorMessage(save.error)}
              </p>
            ) : null}
            {save.isSuccess ? (
              <p className="text-sm text-muted-foreground">Saved.</p>
            ) : null}
            {canEdit ? (
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Save changes"}
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">
                Only OWNER or ADMIN can update tenant settings.
              </p>
            )}
          </form>
        </CardContent>
      </Card>
    </>
  );
}

export default function SettingsPage() {
  return (
    <RequireStaff>
      <SettingsContent />
    </RequireStaff>
  );
}
