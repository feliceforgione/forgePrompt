import { client, REVALIDATE_SECONDS } from "@root/sanity/lib/client";
import { groq } from "next-sanity";
import { GetPostQueryResult } from "@root/sanity.types";

type Param = string | string[];
export interface SearchParams {
  date?: Param;
  title?: Param;
  postType?: Param;
  category?: Param;
  tag?: Param;
  search?: Param;
}

export interface IComment {
  name: string;
  email: string;
  comment: string;
  _id: string;
  _createdAt: string;
}

const postFields = `
  _id,
  publishedAt,
  title,
  "slug":slug.current,
  author-> {
    name,
    image
  },
  postType,
  'categories': categories[]->,
  'tags': tags[]->,
  mainImage,
  settings,
  excerpt,
  body`;

const headings = `"headings": body[style in ["h2", "h3", "h4", "h5"]]`;
const comments = `"comments": *[_type == "comment" && post._ref == ^._id] | order(_createdAt desc) {name, comment, _createdAt, _id}`;

type GetPostQueryResultExpanded = GetPostQueryResult & {
  headings?: Array<string | HTMLHeadElement>;
  comments?: IComment[];
};

const one = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
const direction = (v?: string | string[]) => {
  const d = one(v)?.toLowerCase();
  return d === "asc" || d === "desc" ? d : undefined;
};

export async function getPost(slug: string = "") {
  const getPostQuery = groq`*[_type == "post" && slug.current == $slug][0] {${postFields}, ${headings}, ${comments}}`;

  return await client.fetch<GetPostQueryResultExpanded>(
    getPostQuery,
    { slug },
    { next: { revalidate: REVALIDATE_SECONDS, tags: ["sanity", "comments"] } }
  );
}

export async function getPosts(
  searchParams: SearchParams = {}
): Promise<GetPostQueryResult[]> {
  const category = one(searchParams.category);
  const tag = one(searchParams.tag);
  const postType = one(searchParams.postType);
  const search = one(searchParams.search);
  const date = direction(searchParams.date);
  const title = direction(searchParams.title);

  // User input is only ever passed as GROQ parameters, never interpolated.
  const params: Record<string, string> = {};
  let filter = `_type=="post"`;
  if (category) {
    filter += ` && ($category in categories[]->slug.current)`;
    params.category = category;
  }
  if (tag) {
    filter += ` && ($tagSlug in tags[]->slug.current)`;
    params.tagSlug = tag;
  }
  if (postType) {
    filter += ` && postType == $postType`;
    params.postType = postType;
  }
  if (search) {
    filter += ` && (title match $search || body match $search)`;
    params.search = search;
  }

  // Sort direction is restricted to a fixed allow-list ("asc" | "desc").
  const order = date
    ? `publishedAt ${date}`
    : title
      ? `title ${title}`
      : "publishedAt desc";

  return await client.fetch(
    groq`*[${filter}] | order(${order}) {${postFields}}`,
    params,
    { next: { revalidate: REVALIDATE_SECONDS, tags: ["sanity"] } }
  );
}

export async function getPostsByTag(
  tag: string = ""
): Promise<GetPostQueryResult[]> {
  return await client.fetch<GetPostQueryResult[]>(
    groq`*[_type == "post" && references(*[_type == "tag" && slug.current == $tagSlug]._id)] {
      ${postFields}}`,
    { tagSlug: tag },
    { next: { revalidate: REVALIDATE_SECONDS, tags: ["sanity"] } }
  );
}
