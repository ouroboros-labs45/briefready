import { ApiError, Review, ReviewRequest } from "./contract";

export async function getReview(text: string) {
  const request = ReviewRequest.parse({ text });
  const response = await fetch("/api/review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(ApiError.parse(data).error);
  const review = Review.parse(data);
  if (review.text !== request.text || review.source === "sample")
    throw new Error("Invalid review");
  return review;
}
