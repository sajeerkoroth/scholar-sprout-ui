import { Injectable, signal } from '@angular/core';

/**
 * Read-aloud with the browser's built-in speech (Web Speech API, DECISIONS "M3 practice").
 * When it is missing, `available` is false and the UI says so; the spoken text is never shown instead.
 */
@Injectable({ providedIn: 'root' })
export class SpeechService {
  private readonly synth: SpeechSynthesis | undefined =
    typeof window !== 'undefined' && 'speechSynthesis' in window
      ? window.speechSynthesis
      : undefined;

  readonly available = signal(!!this.synth && typeof SpeechSynthesisUtterance !== 'undefined');
  readonly speaking = signal(false);
  private primed = false;

  speak(text: string, rate = 0.9) {
    if (!this.synth || !text) return;
    this.synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-IN';
    u.rate = rate;
    u.onstart = () => this.speaking.set(true);
    u.onend = u.onerror = () => this.speaking.set(false);
    this.synth.speak(u);
  }

  /** Call from a tap: an empty utterance unlocks speech on browsers that need a gesture first (iOS Safari). */
  prime() {
    if (this.primed || !this.synth) return;
    this.primed = true;
    this.synth.speak(new SpeechSynthesisUtterance(''));
  }

  stop() {
    this.synth?.cancel();
    this.speaking.set(false);
  }
}
