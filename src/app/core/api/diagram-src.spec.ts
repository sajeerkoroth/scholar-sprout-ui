import { diagramSrc } from './diagram-src';

describe('diagramSrc', () => {
  it('makes a base64 SVG data URL that decodes back to the same text, UTF-8 included', () => {
    const svg = '<svg viewBox="0 0 10 10"><title>½ shaded – “strip”</title></svg>';
    const url = diagramSrc(svg);
    expect(url.startsWith('data:image/svg+xml;base64,')).toBe(true);
    const binary = atob(url.slice('data:image/svg+xml;base64,'.length));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    expect(new TextDecoder().decode(bytes)).toBe(svg);
  });

  it('handles an SVG at the API size limit (100 KB)', () => {
    const svg = `<svg viewBox="0 0 1 1">${'<rect/>'.repeat(14_000)}</svg>`;
    expect(diagramSrc(svg).length).toBeGreaterThan(100_000);
  });
});
