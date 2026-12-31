import { htmlToHast, type HastNode } from 'satteri';
import type { PublishedPost } from './published';

const maxLength = 135;

export function toPlainTextPreview({ rendered }: Pick<PublishedPost, 'rendered'>) {
  const text = getText(htmlToHast(rendered!.html, { fragment: true })).replaceAll(/\s+/g, ' ').trim();
  return `${text.slice(0, maxLength)}…`;
}

function getText(node: HastNode): string {
  if (node.type === 'text') {
    return node.value;
  }
  if (!('children' in node) || (node.type === 'element' && ['script', 'style'].includes(node.tagName))) {
    return '';
  }
  return node.children.map(getText).join('');
}
