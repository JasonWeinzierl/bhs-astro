import type { CollectionEntry } from 'astro:content';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Leadership, Post } from '../src/content.config';
import {
  getAlbums,
  getCurrentBanners,
  getCurrentDirectors,
  getCurrentOfficers,
  getPublishedAuthors,
  getPublishedCategories,
  getPublishedPosts,
} from '../src/content/published';

type Entry = { id: string; collection: string; data: unknown };

let content: Entry[] = [];

vi.mock('astro:content', () => ({
  getCollection: async (collection: string, filter: (entry: Entry) => boolean = () => true) =>
    content.filter(entry => entry.collection === collection && filter(entry)),
  getEntry: async (key: string | { collection: string; id: string }, id?: string) => {
    const link = typeof key === 'string' ? { collection: key, id } : key;
    return content.find(entry => entry.collection === link.collection && entry.id === link.id);
  },
}));

const now = new Date('2026-06-01T12:00:00Z');
const justBefore = new Date(now.getTime() - 1);
const justAfter = new Date(now.getTime() + 1);

const post = (id: string, data: Partial<Post>): CollectionEntry<'posts'> => ({
  id,
  collection: 'posts',
  data: { title: 'Title', datePublished: justBefore, categories: [], ...data },
});

const banner = (id: string, window: { start: Date; end?: Date }): CollectionEntry<'banners'> => ({
  id,
  collection: 'banners',
  data: { id, theme: 'Info', ...window },
});

const leadership = (data: Partial<Leadership>): CollectionEntry<'leadership'> => ({
  id: 'leadership',
  collection: 'leadership',
  data: { officers: [], directors: [], ...data },
});

const category: CollectionEntry<'categories'> = {
  id: 'newsletters',
  collection: 'categories',
  data: { slug: 'newsletters', name: 'Newsletters' },
};

const album: CollectionEntry<'albums'> = {
  id: 'museum',
  collection: 'albums',
  data: { name: 'Museum', photos: [] },
};

const ids = (entries: { id: string }[]) => entries.map(({ id }) => id);
const names = (people: { name: string }[]) => people.map(({ name }) => name);

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getPublishedPosts', () => {
  it('should take the year of a post from its UTC date', async () => {
    vi.stubEnv('TZ', 'America/Chicago');
    content = [post('new-years-eve', { datePublished: new Date('2025-12-31T18:00:00-06:00') })];

    expect(await getPublishedPosts(now)).toMatchObject([{ year: 2026 }]);
  });

  it('should publish posts from the instant of their date', async () => {
    content = [
      post('past', { datePublished: justBefore }),
      post('this-instant', { datePublished: now }),
      post('future', { datePublished: justAfter }),
    ];

    expect(ids(await getPublishedPosts(now))).toEqual(['this-instant', 'past']);
  });

  it('should order posts from newest to oldest', async () => {
    content = [
      post('middle', { datePublished: new Date('2025-01-01T00:00:00Z') }),
      post('newest', { datePublished: new Date('2026-01-01T00:00:00Z') }),
      post('oldest', { datePublished: new Date('2024-01-01T00:00:00Z') }),
    ];

    expect(ids(await getPublishedPosts(now))).toEqual(['newest', 'middle', 'oldest']);
  });

  it('should publish a post with its categories and album', async () => {
    const stories = { ...category, id: 'stories' };
    content = [category, stories, album, post('linked', {
      categories: [{ collection: 'categories', id: 'newsletters' }, { collection: 'categories', id: 'stories' }],
      album: { collection: 'albums', id: 'museum' },
    })];

    expect(await getPublishedPosts(now)).toMatchObject([{ id: 'linked', categories: [category, stories], album }]);
  });

  it('should error when an unpublished post links to a missing category', async () => {
    content = [category, post('future', {
      datePublished: justAfter,
      categories: [{ collection: 'categories', id: 'newsletters' }, { collection: 'categories', id: 'missing' }],
    })];

    await expect(getPublishedPosts(now)).rejects.toThrow('Post "future" links to "missing", which does not exist in categories.');
  });

  it('should error when an unpublished post links to a missing album', async () => {
    content = [album, post('future', {
      datePublished: justAfter,
      album: { collection: 'albums', id: 'missing' },
    })];

    await expect(getPublishedPosts(now)).rejects.toThrow('Post "future" links to "missing", which does not exist in albums.');
  });
});

describe('getPublishedCategories', () => {
  const inNewsletters = { categories: [{ collection: 'categories' as const, id: 'newsletters' }] };

  it('should group published posts by category', async () => {
    content = [
      category,
      post('older', { ...inNewsletters, datePublished: new Date('2025-01-01T00:00:00Z') }),
      post('newer', inNewsletters),
      post('future', { ...inNewsletters, datePublished: justAfter }),
      post('uncategorized', {}),
    ];

    const categories = await getPublishedCategories(now);

    expect(categories).toMatchObject([{ slug: 'newsletters', name: 'Newsletters' }]);
    expect(categories.map(({ posts }) => ids(posts))).toEqual([['newer', 'older']]);
  });

  it('should order categories by name', async () => {
    const aardvark: CollectionEntry<'categories'> = {
      id: 'zeta',
      collection: 'categories',
      data: { slug: 'zeta', name: 'Aardvark' },
    };
    content = [category, aardvark, post('linked', {
      categories: [{ collection: 'categories', id: 'newsletters' }, { collection: 'categories', id: 'zeta' }],
    })];

    expect(names(await getPublishedCategories(now))).toEqual(['Aardvark', 'Newsletters']);
  });

  it('should omit a category without published posts', async () => {
    content = [category, post('future', { ...inNewsletters, datePublished: justAfter })];

    expect(await getPublishedCategories(now)).toEqual([]);
  });
});

describe('getPublishedAuthors', () => {
  it('should group published posts by username under the name on the newest', async () => {
    content = [
      post('older', { author: { username: 'editor', name: 'Old Name' }, datePublished: new Date('2025-01-01T00:00:00Z') }),
      post('other', { author: { username: 'other', name: 'Other' }, datePublished: new Date('2024-01-01T00:00:00Z') }),
      post('newer', { author: { username: 'editor', name: 'New Name' } }),
      post('future', { author: { username: 'editor', name: 'Future Name' }, datePublished: justAfter }),
    ];

    const authors = await getPublishedAuthors(now);

    expect(authors).toMatchObject([{ username: 'editor', name: 'New Name' }, { username: 'other', name: 'Other' }]);
    expect(authors.map(({ posts }) => ids(posts))).toEqual([['newer', 'older'], ['other']]);
  });

  it('should omit posts without an author', async () => {
    content = [post('anonymous', {})];

    expect(await getPublishedAuthors(now)).toEqual([]);
  });
});

describe('getAlbums', () => {
  const linksMuseum = { album: { collection: 'albums' as const, id: 'museum' } };

  it('should link an album to the post that links to it', async () => {
    content = [album, { ...album, id: 'unlinked' }, post('other', {}), post('linked', linksMuseum)];

    const albums = await getAlbums(now);

    expect(albums.map(({ id, post }) => [id, post?.id])).toEqual([['museum', 'linked'], ['unlinked', undefined]]);
  });

  it('should show an album without its post until the post is published', async () => {
    content = [album, post('future', { ...linksMuseum, datePublished: justAfter })];

    expect(await getAlbums(now)).toEqual([{ ...album, post: undefined }]);
  });

  it('should order albums by the number that starts their slug', async () => {
    content = ['10-newest', '2-middle', '1-oldest'].map(id => ({ ...album, id }));

    expect(ids(await getAlbums(now))).toEqual(['1-oldest', '2-middle', '10-newest']);
  });
});

describe('getCurrentBanners', () => {
  it('should show banners from the instant they start', async () => {
    content = [
      banner('started', { start: justBefore }),
      banner('starting', { start: now }),
      banner('not-started', { start: justAfter }),
    ];

    expect(ids(await getCurrentBanners(now))).toEqual(['started', 'starting']);
  });

  it('should hide banners from the instant they end', async () => {
    const start = new Date('2026-01-01T00:00:00Z');
    content = [
      banner('ended', { start, end: justBefore }),
      banner('ending', { start, end: now }),
      banner('not-ended', { start, end: justAfter }),
      banner('no-end', { start }),
    ];

    expect(ids(await getCurrentBanners(now))).toEqual(['no-end', 'not-ended']);
  });

  it('should order banners from the oldest start, then by id', async () => {
    const older = new Date('2026-01-01T00:00:00Z');
    const newer = new Date('2026-02-01T00:00:00Z');
    content = [
      banner('a-newer', { start: newer }),
      banner('c-older', { start: older }),
      banner('b-older', { start: older }),
    ];

    expect(ids(await getCurrentBanners(now))).toEqual(['b-older', 'c-older', 'a-newer']);
  });
});

describe('getCurrentDirectors', () => {
  it('should show directors whose year has not passed, in order of year', async () => {
    content = [leadership({
      directors: [{ name: 'Next', year: 2027 }, { name: 'Past', year: 2025 }, { name: 'Current', year: 2026 }],
    })];

    expect(names(await getCurrentDirectors(now))).toEqual(['Current', 'Next']);
  });

  it('should hide directors when the next year starts in UTC', async () => {
    content = [leadership({ directors: [{ name: 'Director', year: 2026 }] })];

    expect(names(await getCurrentDirectors(new Date('2026-12-31T23:59:59Z')))).toEqual(['Director']);
    expect(names(await getCurrentDirectors(new Date('2027-01-01T00:00:00Z')))).toEqual([]);
  });
});

describe('getCurrentOfficers', () => {
  const longAgo = new Date('2024-01-01T00:00:00Z');

  it('should show the latest holder of a title to have started', async () => {
    content = [leadership({
      officers: [
        { title: 'President', name: 'Current', dateStarted: justBefore },
        { title: 'President', name: 'Next', dateStarted: justAfter },
        { title: 'President', name: 'Past', dateStarted: longAgo },
      ],
    })];

    expect(names(await getCurrentOfficers(now))).toEqual(['Current']);
  });

  it('should show an officer from the instant they start', async () => {
    content = [leadership({ officers: [{ title: 'President', name: 'Starting', dateStarted: now }] })];

    expect(names(await getCurrentOfficers(now))).toEqual(['Starting']);
  });

  it('should order titles by their first appearance in the file', async () => {
    content = [leadership({
      officers: [
        { title: 'President', name: 'Past President', dateStarted: longAgo },
        { title: 'Treasurer', name: 'Treasurer', dateStarted: longAgo },
        { title: 'President', name: 'President', dateStarted: justBefore },
      ],
    })];

    expect(names(await getCurrentOfficers(now))).toEqual(['President', 'Treasurer']);
  });

  it('should omit a title whose latest holder has a null name', async () => {
    content = [leadership({
      officers: [
        { title: 'President', name: 'Past', dateStarted: longAgo },
        { title: 'President', name: null, dateStarted: justBefore },
      ],
    })];

    expect(await getCurrentOfficers(now)).toEqual([]);
  });
});
