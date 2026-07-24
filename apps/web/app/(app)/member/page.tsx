"use client";

import Link from "next/link";
import { RequireMember } from "@/components/auth/route-guards";
import { PageHeader } from "@/components/shared/page-chrome";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/components/providers/auth-provider";
import { displayName } from "@/lib/types";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function MemberHomeContent() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <>
      <PageHeader
        title={`Welcome, ${displayName(user)}`}
        description="Your member portal for membership and visit history."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Membership</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              Plan details will appear here once your account is linked to a
              customer record.
            </p>
            <Link
              href="/member/membership"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              View membership
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Attendance</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>See visit history and check-in status when linked.</p>
            <Link
              href="/member/attendance"
              className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            >
              View attendance
            </Link>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export default function MemberHomePage() {
  return (
    <RequireMember>
      <MemberHomeContent />
    </RequireMember>
  );
}
