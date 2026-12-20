import "server-only";
import { createClient } from "next-sanity";

import { apiVersion, dataset, projectId } from "../env";

// Write access (Editor token). Server-only: never prefix this variable with
// NEXT_PUBLIC_, or Next.js will copy it into the browser bundle.
export function getWriteClient() {
  const token = process.env.SANITY_API_WRITE_TOKEN;
  if (!token) {
    throw new Error("Missing environment variable: SANITY_API_WRITE_TOKEN");
  }
  return createClient({
    apiVersion,
    dataset,
    projectId,
    useCdn: false,
    token,
  });
}
