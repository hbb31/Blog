/**
 * Reads the post files so tests follow the real content instead of
 * hard-coding sample posts. Drafts are whatever has `status: draft` today.
 */
import { readdirSync, readFileSync } from 'node:fs';

export interface PostFile {
  slug: string;
  title: string;
  status: 'draft' | 'published';
  categories: string[];
}

const dir = 'src/content/posts';

export const posts: PostFile[] = readdirSync(dir)
  .filter((f) => /\.mdx?$/.test(f))
  .map((file) => {
    const text = readFileSync(`${dir}/${file}`, 'utf8');
    const field = (name: string) =>
      (text.match(new RegExp(`^${name}:\\s*(.+)$`, 'm'))?.[1] ?? '').trim().replace(/^(['"])(.*)\1$/, '$2');
    const categories = [...(text.match(/^categories:\n((?:\s+- .+\n)+)/m)?.[1] ?? '').matchAll(/- (.+)/g)].map((m) =>
      m[1]!.trim().replace(/^(['"])(.*)\1$/, '$2'),
    );
    return {
      slug: file.replace(/\.mdx?$/, ''),
      title: field('title'),
      status: field('status') === 'draft' ? 'draft' : 'published',
      categories,
    };
  });

export const published = posts.filter((p) => p.status === 'published');
export const drafts = posts.filter((p) => p.status === 'draft');

/** Categories that have at least one published post. */
export const categoriesWithPosts = [...new Set(published.flatMap((p) => p.categories))];
