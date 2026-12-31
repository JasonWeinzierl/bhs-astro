import { describe, expect, it } from 'vitest';
import { toPlainTextPreview } from '../src/content/preview';

const preview = (html: string) => toPlainTextPreview({ rendered: { html } });

describe('toPlainTextPreview', () => {
  it('should keep only the text of a rendered post', () => {
    expect(preview('<h2 id="note">A Note</h2>\n<p><em>Editor</em></p>\n<p>The 150<sup>th</sup>\nyear</p>\n'))
      .toBe('A Note Editor The 150th year…');
  });

  it('should omit an image whose description contains a tag delimiter', () => {
    expect(preview('<p><img src="a.jpg" alt="Main St > Walnut St">Downtown</p>')).toBe('Downtown…');
  });

  it('should omit the content of scripts and styles', () => {
    expect(preview('<script>alert("<b>1</b>")</script><STYLE>p > a {}</STYLE><p>Text</p>')).toBe('Text…');
  });

  it('should show escaped characters as the author typed them', () => {
    expect(preview('<p>Reunion &amp; Tour, 1 &lt; 2 &gt; 0, &amp;lt;</p>')).toBe('Reunion & Tour, 1 < 2 > 0, &lt;…');
  });

  it('should cut the text at 135 characters', () => {
    expect(preview(`<p>${'a'.repeat(135)}b</p>`)).toBe(`${'a'.repeat(135)}…`);
  });
});
