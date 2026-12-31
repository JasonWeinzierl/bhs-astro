import { defineCollection, reference } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';

const contentDir = '../../content';

const instant = z.iso.datetime({
  offset: true,
  error: 'Expected a quoted date and time with an offset, such as "2026-01-15T12:00:00-06:00"',
}).pipe(z.coerce.date());

const author = z.strictObject({
  username: z.string().regex(/^[^/]+$/, 'Expected a username that is not empty and has no "/"'),
  name: z.string().optional(),
}).transform(({ username, name }) => ({ username, name: name ?? username }));

export const collections = {
  posts: defineCollection({
    loader: glob({ base: `${contentDir}/posts`, pattern: '*.md' }),
    schema: z.strictObject({
      title: z.string(),
      datePublished: instant,
      dateModified: instant.optional(),
      author: author.optional(),
      categories: z.array(reference('categories')),
      album: reference('albums').optional(),
    }),
  }),
  categories: defineCollection({
    loader: file(`${contentDir}/categories.json`, {
      parser: text => z.array(z.looseObject({ slug: z.string().min(1) })).parse(JSON.parse(text)),
    }),
    schema: z.strictObject({
      slug: z.string(),
      name: z.string(),
    }),
  }),
  albums: defineCollection({
    loader: glob({ base: `${contentDir}/albums`, pattern: '*.json' }),
    schema: z.strictObject({
      name: z.string(),
      description: z.string().optional(),
      bannerPhotoId: z.string().optional(),
      author: author.optional(),
      photos: z.array(z.strictObject({
        id: z.string().regex(/^[\w-]+$/, 'Expected a photo id of only letters, digits, "_", and "-"'),
        name: z.string().optional(),
        url: z.url(),
        datePosted: instant,
        author: author.optional(),
        description: z.string().optional(),
      })),
    }).refine(
      ({ bannerPhotoId, photos }) => bannerPhotoId === undefined || photos.some(({ id }) => id === bannerPhotoId),
      { path: ['bannerPhotoId'], error: 'Expected the id of a photo in this album' },
    ).transform(({ photos, ...album }) => ({
      ...album,
      photos: photos.map((photo, index) => ({ ...photo, name: photo.name ?? `Photo ${index + 1} of ${photos.length}` })),
    })),
  }),
  banners: defineCollection({
    loader: file(`${contentDir}/banners.json`, {
      parser: text => z.array(z.looseObject({ id: z.string().min(1) })).parse(JSON.parse(text)),
    }),
    schema: z.strictObject({
      id: z.string(),
      theme: z.enum(['None', 'Primary', 'Secondary', 'Success', 'Danger', 'Warning', 'Info']),
      lead: z.string().optional(),
      body: z.string().optional(),
      start: instant,
      end: instant.optional(),
    }),
  }),
  leadership: defineCollection({
    loader: glob({ base: contentDir, pattern: 'leadership.json' }),
    schema: z.strictObject({
      officers: z.array(z.strictObject({
        title: z.string(),
        name: z.string().nullable(),
        dateStarted: instant,
      })),
      directors: z.array(z.strictObject({
        name: z.string(),
        year: z.int(),
      })),
    }),
  }),
  museumSchedule: defineCollection({
    loader: glob({ base: contentDir, pattern: 'museum-schedule.json' }),
    schema: z.strictObject({
      days: z.array(z.strictObject({
        dayOfWeek: z.int().min(0).max(6),
        fromTime: z.iso.time({ precision: -1 }),
        toTime: z.iso.time({ precision: -1 }),
      })),
      months: z.strictObject({
        startMonth: z.int().min(1).max(12),
        endMonth: z.int().min(1).max(12),
      }),
    }),
  }),
};
