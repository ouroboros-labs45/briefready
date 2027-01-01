import { Suspense } from "react";
import { connection } from "next/server";
import { privacyLine } from "@/lib/server/model";
import Home from "./home";

// Read when the page is opened, so the line matches the services set up now.
async function Privacy() {
  await connection();
  return <span>{privacyLine()}</span>;
}

export default function Page() {
  return (
    <Home
      privacy={
        <Suspense fallback="An AI service may read and keep your message, so leave out private details.">
          <Privacy />
        </Suspense>
      }
    />
  );
}
