import { describe, expect, it } from 'vitest';
import type { Post } from '../src/content.config';
import { toBlogPostingJsonLd } from '../src/content/json-ld';
import type { PublishedPost } from '../src/content/published';

const post = (data: Partial<Post>): PublishedPost => ({
  id: 'post',
  year: 2026,
  collection: 'posts',
  data: { title: 'Title', datePublished: new Date('2026-01-15T18:00:00Z'), categories: [], ...data },
  categories: [{ id: 'newsletters', collection: 'categories', data: { slug: 'newsletters', name: 'Newsletters' } }],
  album: undefined,
});

describe('toBlogPostingJsonLd', () => {
  it('should describe a post with an author', () => {
    const jsonLd = toBlogPostingJsonLd(post({
      author: { username: 'editor', name: 'Editor' },
      dateModified: new Date('2026-02-01T18:00:00Z'),
    }));

    expect(JSON.parse(jsonLd)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: 'Title',
      name: 'Title',
      author: { '@type': 'Person', name: 'Editor' },
      datePublished: '2026-01-15T18:00:00.000Z',
      dateModified: '2026-02-01T18:00:00.000Z',
      keywords: ['Newsletters'],
    });
  });

  it('should omit the author of a post without one', () => {
    expect(JSON.parse(toBlogPostingJsonLd(post({})))).not.toHaveProperty('author');
  });

  it('should date an unmodified post by its publication', () => {
    expect(JSON.parse(toBlogPostingJsonLd(post({})))).toMatchObject({ dateModified: '2026-01-15T18:00:00.000Z' });
  });

  it('should not let a title close the script element', () => {
    const jsonLd = toBlogPostingJsonLd(post({ title: '</script>' }));

    expect(jsonLd).not.toContain('</script>');
    expect(JSON.parse(jsonLd)).toMatchObject({ headline: '</script>' });
  });
});
