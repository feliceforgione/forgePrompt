import { Tag } from "@root/sanity.types";
import { client, REVALIDATE_SECONDS } from "@root/sanity/lib/client";
import { groq } from "next-sanity";

export async function getTagCounts() {
  return await client.fetch(
    groq`*[_type == 'tag'] {
        "value": slug.current,
        "count": count(*[_type == "post" && references("tags", ^._id)])
      }`,
    {},
    { next: { revalidate: REVALIDATE_SECONDS, tags: ["sanity"] } }
  );
}

export async function getTags() {
  return await client.fetch<Tag[]>(
    groq`*[_type == 'tag'] {
        title,
        slug
      }`,
    {},
    { next: { revalidate: REVALIDATE_SECONDS, tags: ["sanity"] } }
  );
}
