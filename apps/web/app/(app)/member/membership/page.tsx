"use client";

import { RequireMember } from "@/components/auth/route-guards";
import { EmptyBlock, PageHeader } from "@/components/shared/page-chrome";

function MembershipContent() {
  return (
    <>
      <PageHeader
        title="Membership"
        description="Your active plan and renewal dates"
      />
      <EmptyBlock
        title="No linked membership yet"
        description="Ask your gym staff to connect this login to your member profile. Member self-service APIs will land in a later sprint."
      />
    </>
  );
}

export default function MemberMembershipPage() {
  return (
    <RequireMember>
      <MembershipContent />
    </RequireMember>
  );
}
