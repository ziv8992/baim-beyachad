import { Suspense } from "react";
import { RequireAuth } from "@/components/RequireAuth";
import { Loading } from "@/components/ui";
import { DecisionView } from "./DecisionView";

export default function DecisionPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-10 sm:px-8">
      <RequireAuth>
        {/* DecisionView reads the trip id from the URL, so it needs a Suspense boundary. */}
        <Suspense fallback={<Loading />}>
          <DecisionView />
        </Suspense>
      </RequireAuth>
    </main>
  );
}
