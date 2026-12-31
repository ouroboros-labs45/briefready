import { ApiError } from "@/lib/contract";

export function POST() {
  return Response.json(
    ApiError.parse({ error: "The review service is not connected yet." }),
    { status: 501 },
  );
}
