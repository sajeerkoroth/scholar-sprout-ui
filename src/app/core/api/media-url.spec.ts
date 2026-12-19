import { mediaUrl } from './media-url';

describe('mediaUrl', () => {
  it('maps the API media path to the API base URL', () => {
    expect(mediaUrl('/api/v1/media/abc', '/scholarsprout/api/v1')).toBe('/scholarsprout/api/v1/media/abc');
  });

  it('keeps the path when the API is served at the root', () => {
    expect(mediaUrl('/api/v1/media/abc', '/api/v1')).toBe('/api/v1/media/abc');
  });

  it('leaves other URLs alone', () => {
    expect(mediaUrl('https://example.test/a.svg', '/scholarsprout/api/v1')).toBe('https://example.test/a.svg');
    expect(mediaUrl('/api/v10/x', '/scholarsprout/api/v1')).toBe('/api/v10/x');
  });
});
