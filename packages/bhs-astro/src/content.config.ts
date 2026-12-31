import { defineCollection, reference } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';

const contentDir = '../../content';

const instant = z.iso.datetime({
  offset: true,
  error: 'Expected a quoted date and time with an offset, such as "2026-01-15T12:00:00-06:00"',
}).pipe(z.coerce.date());

export type Author = z.infer<typeof authorSchema>;
const authorSchema = z.strictObject({
  username: z.string().regex(/^[^/]+$/, 'Expected a username that is not empty and has no "/"'),
  name: z.string().optional(),
}).transform(({ username, name }) => ({ username, name: name ?? username }));

export type Post = z.infer<typeof postSchema>;
const postSchema = z.strictObject({
  title: z.string(),
  datePublished: instant,
  dateModified: instant.optional(),
  author: authorSchema.optional(),
  categories: z.array(reference('categories')),
  album: reference('albums').optional(),
});

export type Category = z.infer<typeof categorySchema>;
const categorySchema = z.strictObject({
  slug: z.string(),
  name: z.string(),
});

export type Photo = z.infer<typeof photoSchema>;
const photoSchema = z.strictObject({
  id: z.string().regex(/^[\w-]+$/, 'Expected a photo id of only letters, digits, "_", and "-"'),
  name: z.string().optional(),
  url: z.url(),
  datePosted: instant,
  author: authorSchema.optional(),
  description: z.string().optional(),
});

export type Album = z.infer<typeof albumSchema>;
const albumSchema = z.strictObject({
  name: z.string(),
  description: z.string().optional(),
  bannerPhotoId: z.string().optional(),
  author: authorSchema.optional(),
  photos: z.array(photoSchema),
}).refine(
  ({ bannerPhotoId, photos }) => bannerPhotoId === undefined || photos.some(({ id }) => id === bannerPhotoId),
  { path: ['bannerPhotoId'], error: 'Expected the id of a photo in this album' },
).transform(({ photos, ...album }) => ({
  ...album,
  photos: photos.map((photo, index) => ({ ...photo, name: photo.name ?? `Photo ${index + 1} of ${photos.length}` })),
}));

export type BannerTheme = z.infer<typeof bannerThemeSchema>;
const bannerThemeSchema = z.enum(['None', 'Primary', 'Secondary', 'Success', 'Danger', 'Warning', 'Info']);

export type Banner = z.infer<typeof bannerSchema>;
const bannerSchema = z.strictObject({
  id: z.string(),
  theme: bannerThemeSchema,
  lead: z.string().optional(),
  body: z.string().optional(),
  start: instant,
  end: instant.optional(),
}).refine(({ lead, body }) => lead || body, 'Expected a banner with a lead, a body, or both');

export type Officer = z.infer<typeof officerSchema>;
const officerSchema = z.strictObject({
  title: z.string(),
  name: z.string().nullable(),
  dateStarted: instant,
});

export type Director = z.infer<typeof directorSchema>;
const directorSchema = z.strictObject({
  name: z.string(),
  year: z.int(),
});

export type Leadership = z.infer<typeof leadershipSchema>;
const leadershipSchema = z.strictObject({
  officers: z.array(officerSchema),
  directors: z.array(directorSchema),
});

export type MuseumScheduleDay = z.infer<typeof museumScheduleDaySchema>;
const museumScheduleDaySchema = z.strictObject({
  dayOfWeek: z.int().min(0).max(6),
  fromTime: z.iso.time({ precision: -1 }),
  toTime: z.iso.time({ precision: -1 }),
});

export type MuseumScheduleMonths = z.infer<typeof museumScheduleMonthsSchema>;
const museumScheduleMonthsSchema = z.strictObject({
  startMonth: z.int().min(1).max(12),
  endMonth: z.int().min(1).max(12),
});

export type MuseumSchedule = z.infer<typeof museumScheduleSchema>;
const museumScheduleSchema = z.strictObject({
  days: z.array(museumScheduleDaySchema),
  months: museumScheduleMonthsSchema,
});

export const collections = {
  posts: defineCollection({
    loader: glob({ base: `${contentDir}/posts`, pattern: '*.md' }),
    schema: postSchema,
  }),
  categories: defineCollection({
    loader: file(`${contentDir}/categories.json`, {
      parser: text => z.array(z.looseObject({ slug: z.string().min(1) })).parse(JSON.parse(text)),
    }),
    schema: categorySchema,
  }),
  albums: defineCollection({
    loader: glob({ base: `${contentDir}/albums`, pattern: '*.json' }),
    schema: albumSchema,
  }),
  banners: defineCollection({
    loader: file(`${contentDir}/banners.json`, {
      parser: text => z.array(z.looseObject({ id: z.string().min(1) })).parse(JSON.parse(text)),
    }),
    schema: bannerSchema,
  }),
  leadership: defineCollection({
    loader: glob({ base: contentDir, pattern: 'leadership.json' }),
    schema: leadershipSchema,
  }),
  museumSchedule: defineCollection({
    loader: glob({ base: contentDir, pattern: 'museum-schedule.json' }),
    schema: museumScheduleSchema,
  }),
};
