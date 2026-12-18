import { Suspense } from "react";
import LoginPage from "./login-form";

// Per-request page: next and error come from the URL.
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={null}>
      <LoginPage />
    </Suspense>
  );
}
