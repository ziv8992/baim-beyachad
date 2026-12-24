import { RequireAuth } from "@/components/RequireAuth";
import { MyTrips } from "./MyTrips";

export default function TripsPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-10 sm:px-8">
      <RequireAuth>
        <MyTrips />
      </RequireAuth>
    </main>
  );
}
