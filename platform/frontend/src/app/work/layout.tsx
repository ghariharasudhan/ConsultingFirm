import { WorkShell } from "@/components/work/work-shell";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <WorkShell>{children}</WorkShell>;
}
