import { z } from 'astro/zod';
import { describe, expect, it, vi } from 'vitest';
import { collections } from '../src/content.config';

vi.mock('astro:content', () => ({
  defineCollection: (config: unknown) => config,
  reference: () => z.string(),
}));

describe('posts schema', () => {
  const parsePost = (datePublished: unknown, username = 'editor') => (collections.posts.schema as z.ZodType).parse({
    title: 'Title',
    datePublished,
    author: { username },
    categories: [],
  });

  it('should accept a date string with an offset', () => {
    expect(parsePost('2026-01-15T12:00:00-06:00')).toMatchObject({ datePublished: new Date('2026-01-15T18:00:00Z') });
  });

  it.each([
    new Date('2026-01-15T12:00:00Z'),
    '2026-01-15T12:00:00',
  ])('should reject a date whose offset is unknown: %o', date => {
    expect(() => parsePost(date)).toThrow('Expected a quoted date and time with an offset');
  });

  it('should name an author without a name by username', () => {
    expect(parsePost('2026-01-15T12:00:00-06:00')).toMatchObject({ author: { username: 'editor', name: 'editor' } });
  });

  it.each(['', 'first/last'])('should reject a username that cannot be a page address: "%s"', username => {
    expect(() => parsePost('2026-01-15T12:00:00-06:00', username)).toThrow('Expected a username that is not empty and has no');
  });
});

describe('albums schema', () => {
  const parseAlbum = (bannerPhotoId: string) => (collections.albums.schema as z.ZodType).parse({
    name: 'Album',
    bannerPhotoId,
    photos: [{ id: 'own-photo', url: 'https://example.com/photo.jpg', datePosted: '2026-01-15T12:00:00-06:00' }],
  });

  it('should accept a banner photo from the album', () => {
    expect(parseAlbum('own-photo')).toMatchObject({ bannerPhotoId: 'own-photo' });
  });

  it('should reject a banner photo from outside the album', () => {
    expect(() => parseAlbum('other-photo')).toThrow('Expected the id of a photo in this album');
  });

  it.each(['', 'a/b', 'a#b', 'a?b'])('should reject a photo id that cannot be a page address: "%s"', id => {
    expect(() => (collections.albums.schema as z.ZodType).parse({
      name: 'Album',
      photos: [{ id, url: 'https://example.com/photo.jpg', datePosted: '2026-01-15T12:00:00-06:00' }],
    })).toThrow('Expected a photo id of only letters');
  });

  it('should name a photo without a name by its position in the album', () => {
    const photo = { url: 'https://example.com/photo.jpg', datePosted: '2026-01-15T12:00:00-06:00' };

    const album = (collections.albums.schema as z.ZodType).parse({
      name: 'Album',
      photos: [{ ...photo, id: 'unnamed' }, { ...photo, id: 'named', name: 'City Hall' }],
    });

    expect(album).toMatchObject({ photos: [{ name: 'Photo 1 of 2' }, { name: 'City Hall' }] });
  });
});

describe('banners schema', () => {
  const parseBanner = (text: { lead?: string; body?: string }) => (collections.banners.schema as z.ZodType).parse({
    id: 'banner',
    theme: 'Info',
    start: '2026-01-15T12:00:00-06:00',
    ...text,
  });

  it.each([{ lead: 'Closed' }, { body: 'Closed' }, { lead: '', body: 'Closed' }])('should accept a banner with text: %o', text => {
    expect(parseBanner(text)).toMatchObject(text);
  });

  it.each([{}, { lead: '', body: '' }])('should reject a banner without text: %o', text => {
    expect(() => parseBanner(text)).toThrow('Expected a banner with a lead, a body, or both');
  });
});
