import { getCollection, getEntry, type CollectionEntry } from 'astro:content';

export type PublishedPost = Awaited<ReturnType<typeof getPublishedPosts>>[number];
export type PublishedCategory = Awaited<ReturnType<typeof getPublishedCategories>>[number];

export async function getPublishedPosts(now = new Date()) {
  const posts = await getCollection('posts');
  const linkedPosts = await Promise.all(posts.map(resolveLinks));
  return linkedPosts
    .filter(({ data }) => data.datePublished <= now)
    .toSorted((a, b) => b.data.datePublished.getTime() - a.data.datePublished.getTime())
    .map(post => ({ ...post, year: post.data.datePublished.getUTCFullYear() }));
}

export async function getPublishedCategories(now = new Date()) {
  const posts = await getPublishedPosts(now);
  const categories = await getCollection('categories');
  return categories
    .map(({ id, data }) => ({
      slug: id,
      name: data.name,
      posts: posts.filter(post => post.categories.some(category => category.id === id)),
    }))
    .filter(category => category.posts.length > 0)
    .toSorted((a, b) => a.name.localeCompare(b.name));
}

export async function getPublishedAuthors(now = new Date()) {
  const posts = await getPublishedPosts(now);
  const postsByUsername = Map.groupBy(posts, ({ data }) => data.author?.username);
  return [...postsByUsername.values()].flatMap(authorPosts => {
    const latestAuthor = authorPosts[0]?.data.author;
    return latestAuthor ? [{ ...latestAuthor, posts: authorPosts }] : [];
  });
}

export async function getAlbums(now = new Date()) {
  const posts = await getPublishedPosts(now);
  const albums = await getCollection('albums');
  return albums
    .map(album => ({ ...album, post: posts.find(post => post.album?.id === album.id) }))
    .toSorted((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
}

export async function getCurrentBanners(now = new Date()) {
  const banners = await getCollection('banners', ({ data }) => data.start <= now && (!data.end || now < data.end));
  return banners.toSorted((a, b) => a.data.start.getTime() - b.data.start.getTime() || a.id.localeCompare(b.id));
}

export async function getCurrentDirectors(now = new Date()) {
  const leadership = await getEntry('leadership', 'leadership');
  return (leadership?.data.directors ?? [])
    .filter(({ year }) => year >= now.getUTCFullYear())
    .toSorted((a, b) => a.year - b.year);
}

export async function getCurrentOfficers(now = new Date()) {
  const leadership = await getEntry('leadership', 'leadership');
  const holdersByTitle = Map.groupBy(leadership?.data.officers ?? [], ({ title }) => title);
  return [...holdersByTitle.values()].flatMap(holders => {
    const current = holders
      .filter(({ dateStarted }) => dateStarted <= now)
      .toSorted((a, b) => a.dateStarted.getTime() - b.dateStarted.getTime())
      .at(-1);
    return current && current.name !== null ? [{ ...current, name: current.name }] : [];
  });
}

async function resolveLinks(post: CollectionEntry<'posts'>) {
  const resolve = async <C extends 'albums' | 'categories'>(link: { collection: C; id: string }) => {
    const entry = await getEntry(link);
    if (!entry) {
      throw new Error(`Post "${post.id}" links to "${link.id}", which does not exist in ${link.collection}.`);
    }
    return entry;
  };

  return {
    ...post,
    categories: await Promise.all(post.data.categories.map(resolve)),
    album: post.data.album && await resolve(post.data.album),
  };
}
