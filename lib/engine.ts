import { Review, ReviewRequest } from "./contract";

const failed = "We couldn’t review this message. Your text is still here.";
const tooLong = "This message is too long. Use 20,000 characters or less.";
export async function getReview(text: string, client?: string) {
  if (text.length > 20000) throw new Error(tooLong);
  const request = ReviewRequest.parse({ text, client });
  let response: Response;
  try {
    response = await fetch("/api/review", {
      method: "POST",
      signal: AbortSignal.timeout(45000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError")
      throw new Error(
        "The review timed out. Your message is still here. Please try again.",
      );
    throw new Error("No connection. Check your internet and try again.");
  }
  if (response.status === 413) throw new Error(tooLong);
  if ([429, 502, 503, 504].includes(response.status))
    throw new Error("The service is busy. Try again shortly.");
  if (!response.ok) throw new Error(failed);
  const data = await response.json().catch(() => null);
  const review = Review.safeParse(data);
  if (
    !review.success ||
    review.data.text !== request.text ||
    review.data.source === "sample"
  )
    throw new Error(failed);
  return review.data;
}
