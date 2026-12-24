import { RequireAuth } from "@/components/RequireAuth";
import { NewTripForm } from "./NewTripForm";

export default function NewTripPage() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-5 py-10 sm:px-8">
      <RequireAuth>
        <NewTripForm />
      </RequireAuth>
    </main>
  );
}
