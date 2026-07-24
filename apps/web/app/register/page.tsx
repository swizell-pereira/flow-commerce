"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getErrorMessage } from "@/lib/api";
import { homePathForRole } from "@/lib/types";

const schema = z.object({
  businessName: z.string().min(2, "Business name is required"),
  firstName: z.string().min(1, "First name is required"),
  lastName: z.string().min(1, "Last name is required"),
  email: z.email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

type FormValues = z.infer<typeof schema>;

export default function RegisterPage() {
  const { register: registerTenant } = useAuth();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      businessName: "",
      firstName: "",
      lastName: "",
      email: "",
      password: "",
    },
  });

  async function onSubmit(values: FormValues) {
    setError(null);
    try {
      const user = await registerTenant(values);
      router.replace(homePathForRole(user.role));
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,_oklch(0.88_0.05_195)_0%,_transparent_50%),radial-gradient(ellipse_at_bottom_right,_oklch(0.92_0.04_85)_0%,_transparent_45%)]" />
      <div className="relative z-10 flex w-full max-w-md flex-col items-center gap-6">
        <div className="text-center">
          <p className="text-3xl font-semibold tracking-tight">
            Flow<span className="text-primary">Commerce</span>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Register your gym and owner account
          </p>
        </div>
        <Card className="w-full border-border/80 shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl">Create workspace</CardTitle>
            <CardDescription>
              Starts a new tenant with an OWNER role for you.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={form.handleSubmit(onSubmit)}>
              {(
                [
                  ["businessName", "Business name", "text"],
                  ["firstName", "First name", "text"],
                  ["lastName", "Last name", "text"],
                  ["email", "Email", "email"],
                  ["password", "Password", "password"],
                ] as const
              ).map(([name, label, type]) => (
                <div key={name} className="space-y-1.5">
                  <Label htmlFor={name}>{label}</Label>
                  <Input
                    id={name}
                    type={type}
                    autoComplete={
                      name === "password"
                        ? "new-password"
                        : name === "email"
                          ? "email"
                          : "off"
                    }
                    {...form.register(name)}
                  />
                  {form.formState.errors[name] ? (
                    <p className="text-xs text-destructive">
                      {form.formState.errors[name]?.message}
                    </p>
                  ) : null}
                </div>
              ))}
              {error ? (
                <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              <Button
                type="submit"
                className="w-full"
                disabled={form.formState.isSubmitting}
              >
                {form.formState.isSubmitting ? "Creating…" : "Create account"}
              </Button>
            </form>
            <p className="mt-4 text-center text-sm text-muted-foreground">
              Already registered?{" "}
              <Link
                href="/login"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
