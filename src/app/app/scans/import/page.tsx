import { redirect } from "next/navigation";

export default function ScanImportRedirect() {
  redirect("/app/scans");
}
