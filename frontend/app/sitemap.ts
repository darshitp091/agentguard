import type { MetadataRoute } from "next";

const publicPaths = [
  "",
  "/product",
  "/integrations",
  "/pricing",
  "/security",
  "/about",
  "/contact",
  "/docs",
  "/docs/quickstart",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const lastModified = new Date();

  return publicPaths.map((pathname) => ({
    url: new URL(pathname, siteUrl).toString(),
    lastModified,
    changeFrequency: pathname === "" ? "weekly" : "monthly",
    priority: pathname === "" ? 1 : 0.6,
  }));
}
