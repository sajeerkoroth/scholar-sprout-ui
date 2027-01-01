import { effect, inject, Injectable } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { map } from 'rxjs';

const KEY = 'ss-return';
/** A sign-in given up halfway must not move the next one, maybe a child's, to this page. */
const MAX_AGE_MS = 10 * 60_000;

/**
 * Asks for the password again although the parent is signed in (docs#159), then comes back to the page they were on.
 * Keycloak always returns to the app's start page, so the page is kept in this tab until then.
 */
@Injectable({ providedIn: 'root' })
export class SignInAgainService {
  private readonly oidc = inject(OidcSecurityService);
  private readonly router = inject(Router);
  private readonly signedIn = toSignal(this.oidc.isAuthenticated$.pipe(map((r) => r.isAuthenticated)), { initialValue: false });

  constructor() {
    effect(() => {
      if (this.signedIn()) this.comeBack();
    });
  }

  go() {
    sessionStorage.setItem(KEY, JSON.stringify({ url: this.router.url, at: Date.now() }));
    this.oidc.authorize(undefined, { customParams: { prompt: 'login' } });
  }

  private comeBack() {
    const kept = sessionStorage.getItem(KEY);
    if (!kept) return;
    sessionStorage.removeItem(KEY);
    const { url, at } = JSON.parse(kept) as { url: string; at: number };
    if (Date.now() - at < MAX_AGE_MS) this.router.navigateByUrl(url);
  }
}
