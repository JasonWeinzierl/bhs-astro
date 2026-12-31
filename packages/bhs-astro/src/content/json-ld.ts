import type { PublishedPost } from './published';

export function toBlogPostingJsonLd({ data, categories }: PublishedPost) {
  return escapeForScriptElement(JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: data.title,
    name: data.title,
    author: data.author && { '@type': 'Person', name: data.author.name },
    datePublished: data.datePublished,
    dateModified: data.dateModified ?? data.datePublished,
    keywords: categories.map(category => category.data.name),
  }));
}

const escapeForScriptElement = (json: string) => json.replaceAll('<', String.raw`\u003c`);
