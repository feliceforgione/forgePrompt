import { siteConfig } from "@/config/site";
import { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // "/*?" stops crawlers walking every filter/sort/search combination
      disallow: ["/studio", "/api/", "/*?"],
    },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
