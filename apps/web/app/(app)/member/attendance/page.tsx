"use client";

import { RequireMember } from "@/components/auth/route-guards";
import { EmptyBlock, PageHeader } from "@/components/shared/page-chrome";

function MemberAttendanceContent() {
  return (
    <>
      <PageHeader
        title="Attendance"
        description="Your recent gym visits"
      />
      <EmptyBlock
        title="No visit history available"
        description="Self-service attendance requires a customer-linked MEMBER account. Staff can still check you in at the front desk."
      />
    </>
  );
}

export default function MemberAttendancePage() {
  return (
    <RequireMember>
      <MemberAttendanceContent />
    </RequireMember>
  );
}
