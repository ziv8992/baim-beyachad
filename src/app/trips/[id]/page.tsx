import { Suspense } from "react";
import { RequireAuth } from "@/components/RequireAuth";
import { Loading } from "@/components/ui";
import { TripView } from "./TripView";

export default function TripPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-10 sm:px-8">
      <RequireAuth>
        {/* TripView reads the trip id from the URL, so it needs a Suspense boundary. */}
        <Suspense fallback={<Loading />}>
          <TripView />
        </Suspense>
      </RequireAuth>
    </main>
  );
}
