import type { Metadata } from "next";
import { isAdminAuthed } from "@/lib/admin-auth";
import { listProjects } from "@/lib/projects";
import { getAllViewCounts } from "@/lib/views";
import LoginForm from "@/components/admin/LoginForm";
import AdminDashboard from "@/components/admin/AdminDashboard";

export const revalidate = 0;

export const metadata: Metadata = {
  title: "Admin",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default async function AdminPage() {
  const authed = await isAdminAuthed();

  if (!authed) {
    return <LoginForm />;
  }

  const [projects, viewCounts] = await Promise.all([
    listProjects(),
    getAllViewCounts(),
  ]);

  return <AdminDashboard initialProjects={projects} viewCounts={viewCounts} />;
}
