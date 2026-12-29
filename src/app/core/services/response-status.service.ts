import { inject, Injectable, RESPONSE_INIT } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class ResponseStatusService {
  private readonly responseInit = inject(RESPONSE_INIT, { optional: true });

  setStatus(status: number, statusText?: string): void {
    if (this.responseInit) {
      this.responseInit.status = status;
      if (statusText) {
        this.responseInit.statusText = statusText;
      }
    }
  }

  setNotFound(): void {
    this.setStatus(404, 'Not Found');
  }
}
