"use client";

import { RequireMember } from "@/components/auth/route-guards";
import { PageHeader } from "@/components/shared/page-chrome";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/components/providers/auth-provider";
import { displayName } from "@/lib/types";
import { formatDateTime } from "@/lib/format";

function ProfileContent() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <>
      <PageHeader title="Profile" description="Your account details" />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{displayName(user)}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-muted-foreground">Email</p>
            <p className="mt-1 font-medium">{user.email}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Role</p>
            <Badge variant="secondary" className="mt-1">
              {user.role}
            </Badge>
          </div>
          <div>
            <p className="text-muted-foreground">Last login</p>
            <p className="mt-1 font-medium">
              {formatDateTime(user.lastLoginAt)}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Account status</p>
            <p className="mt-1 font-medium">
              {user.isActive ? "Active" : "Inactive"}
            </p>
          </div>
        </CardContent>
      </Card>
    </>
  );
}

export default function MemberProfilePage() {
  return (
    <RequireMember>
      <ProfileContent />
    </RequireMember>
  );
}
