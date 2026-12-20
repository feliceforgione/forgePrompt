import "server-only";
import { createClient } from "next-sanity";

import { apiVersion, dataset, projectId } from "../env";

// Public reads. No token by default, so requests go through Sanity's CDN
// (apicdn.sanity.io) and never reveal a credential. If the dataset is private,
// set SANITY_API_READ_TOKEN (a Viewer token) on the server.
export const client = createClient({
  apiVersion,
  dataset,
  projectId,
  useCdn: true,
  token: process.env.SANITY_API_READ_TOKEN || undefined,
  perspective: "published",
});

// How long Next.js caches Sanity responses before fetching again.
export const REVALIDATE_SECONDS = 300;
