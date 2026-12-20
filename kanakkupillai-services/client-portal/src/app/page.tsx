import { redirect } from "next/navigation";

// Client Portal's home is the Services page for this prototype — there is no
// dashboard content built yet (see client-development.md).
export default function RootPage() {
  redirect("/services");
}
