import { Suspense } from "react";
import { Loading } from "@/components/ui";
import { LoginForm } from "./LoginForm";

export default function LoginPage() {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 py-10 sm:py-14">
      {/* LoginForm reads ?mode= and ?next= from the URL, so it needs a Suspense boundary. */}
      <Suspense fallback={<Loading />}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
