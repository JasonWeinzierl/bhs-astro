import { getCollection, getEntry, type CollectionEntry } from 'astro:content';

export async function getPublishedPosts(now = new Date()) {
  const posts = await getCollection('posts');
  await Promise.all(posts.map(assertLinksExist));
  return posts.filter(({ data }) => data.datePublished <= now);
}

export async function getCurrentBanners(now = new Date()) {
  return getCollection('banners', ({ data }) => data.start <= now && (!data.end || now < data.end));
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

async function assertLinksExist({ id, data }: CollectionEntry<'posts'>) {
  const links = data.album ? [...data.categories, data.album] : data.categories;
  for (const link of links) {
    if (!await getEntry(link)) {
      throw new Error(`Post "${id}" links to "${link.id}", which does not exist in ${link.collection}.`);
    }
  }
}
