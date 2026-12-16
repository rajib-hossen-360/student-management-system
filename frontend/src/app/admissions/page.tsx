import { ModuleShellPage } from "@/components/shared/module-shell-page";

export default function AdmissionsPage() {
  return (
    <ModuleShellPage
      title="Admission Management"
      description="Online & walk-in admission inquiries, lead follow-ups, and student enrollment conversion."
      phaseLabel="Phase 5"
      allowedRoles={["CENTER_OWNER", "ADMIN_STAFF"]}
    />
  );
}
