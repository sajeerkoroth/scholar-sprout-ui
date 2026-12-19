import { Pipe, PipeTransform } from '@angular/core';
import { environment } from '../../../environments/environment';

const API_PREFIX = '/api/v1';

/**
 * The API returns media as `/api/v1/media/{sha256}` (contract unchanged). The app may be served
 * under a path prefix (docs#49: `/scholarsprout/`), so map that to `environment.apiBaseUrl`.
 * Any other URL is returned as is.
 */
export function mediaUrl(url: string, apiBaseUrl: string = environment.apiBaseUrl): string {
  if (url === API_PREFIX || url.startsWith(`${API_PREFIX}/`)) {
    return apiBaseUrl + url.slice(API_PREFIX.length);
  }
  return url;
}

/** Template form of {@link mediaUrl}: `<img [src]="m.url | mediaUrl" />`. */
@Pipe({ name: 'mediaUrl' })
export class MediaUrlPipe implements PipeTransform {
  transform(url: string): string {
    return mediaUrl(url);
  }
}
