import { getWriteClient } from "@root/sanity/lib/writeClient";
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";

// Simple per-IP limit. In-memory: resets on restart and is per container,
// which is enough for a single Coolify instance.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 3;
const hits = new Map<string, number[]>();

function isRateLimited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 10_000) {
    for (const [key, times] of hits) {
      if (times.every((t) => now - t >= WINDOW_MS)) hits.delete(key);
    }
  }
  return false;
}

const isString = (v: unknown, max: number): v is string =>
  typeof v === "string" && v.trim().length > 0 && v.length <= max;

export async function POST(req: Request) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    req.headers.get("x-real-ip") ||
    "unknown";
  if (isRateLimited(ip)) {
    return NextResponse.json(
      { message: "Too many comments, try again later" },
      { status: 429 }
    );
  }

  let data: Record<string, unknown>;
  try {
    data = await req.json();
  } catch {
    return NextResponse.json({ message: "Invalid request" }, { status: 400 });
  }
  const { name, email, comment, postId, website } = data;

  // Honeypot: the "website" field is hidden from people, so only bots fill it.
  // Pretend success so they don't retry.
  if (website) {
    return NextResponse.json(
      { message: "Comment added successfully" },
      { status: 201 }
    );
  }

  if (
    !isString(name, 100) ||
    !isString(email, 200) ||
    !isString(comment, 5000) ||
    !isString(postId, 100) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    comment.trim().length < 10
  ) {
    return NextResponse.json(
      { message: "All fields are required" },
      { status: 400 }
    );
  }

  try {
    await getWriteClient().create({
      _type: "comment",
      name: name.trim(),
      email: email.trim(),
      comment: comment.trim(),
      post: {
        _type: "reference",
        _ref: postId,
      },
    });
    revalidateTag("comments");
    return NextResponse.json(
      { message: "Comment added successfully" },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to create comment", error);
    return NextResponse.json(
      { message: "Failed to create comment" },
      { status: 500 }
    );
  }
}
