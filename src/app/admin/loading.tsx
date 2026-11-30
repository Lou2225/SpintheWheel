import { AdminPreloader } from "@/features/admin/admin-preloader";

export default function AdminLoading() {
  return (
    <AdminPreloader
      variant="fullscreen"
      label="Initializing Admin Studio…"
      sublabel="Preparing live workspace modules"
    />
  );
}
