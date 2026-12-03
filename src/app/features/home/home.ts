import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { map } from 'rxjs';
import { Me, MeService } from '../../core/api/me.service';

/** M0 walking skeleton: log in, call the secured /me endpoint, show who the API thinks you are. */
@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  private readonly oidc = inject(OidcSecurityService);
  private readonly meService = inject(MeService);

  protected readonly isAuthenticated = toSignal(
    this.oidc.isAuthenticated$.pipe(map((r) => r.isAuthenticated)),
    { initialValue: false },
  );
  protected readonly me = signal<Me | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly loading = signal(false);

  login() {
    this.oidc.authorize();
  }

  logout() {
    this.oidc.logoff().subscribe();
  }

  callApi() {
    this.loading.set(true);
    this.error.set(null);
    this.meService.getMe().subscribe({
      next: (me) => {
        this.me.set(me);
        this.loading.set(false);
      },
      error: (e) => {
        this.error.set(`The API answered ${e.status || 'nothing'}. Is it running on port 8080?`);
        this.loading.set(false);
      },
    });
  }
}
