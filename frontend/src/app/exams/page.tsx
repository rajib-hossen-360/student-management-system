import { ModuleShellPage } from "@/components/shared/module-shell-page";

export default function ExamsPage() {
  return (
    <ModuleShellPage
      title="Examinations & Results"
      description="Examination scheduling, marks entry, grade calculation, and merit list generation."
      phaseLabel="Phase 5"
      allowedRoles={[
        "CENTER_OWNER",
        "ADMIN_STAFF",
        "TEACHER",
        "STUDENT",
        "GUARDIAN",
      ]}
    />
  );
}
