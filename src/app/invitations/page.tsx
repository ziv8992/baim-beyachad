import { RequireAuth } from "@/components/RequireAuth";
import { MyInvitations } from "./MyInvitations";

export default function InvitationsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-10 sm:px-8">
      <RequireAuth>
        <MyInvitations />
      </RequireAuth>
    </main>
  );
}
