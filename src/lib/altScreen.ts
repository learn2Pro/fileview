// Manage the terminal alternate-screen buffer.
//
// Ink does not enter the alt-screen buffer natively, so it would otherwise
// clobber the user's scrollback. We enter it before rendering and MUST restore
// the main screen on every exit path (normal exit, Ctrl-C, signals, crash),
// or the terminal is left in a broken state.
import ansiEscapes from 'ansi-escapes';

let entered = false;
let cleanupRegistered = false;

export function enterAltScreen(): void {
  if (entered) return;
  entered = true;
  process.stdout.write(ansiEscapes.enterAlternativeScreen);
  process.stdout.write(ansiEscapes.cursorHide);
  registerCleanup();
}

export function leaveAltScreen(): void {
  if (!entered) return;
  entered = false;
  process.stdout.write(ansiEscapes.cursorShow);
  process.stdout.write(ansiEscapes.exitAlternativeScreen);
}

// Register process-level handlers so the screen is always restored, even on
// uncaught crashes or signals. Idempotent.
function registerCleanup(): void {
  if (cleanupRegistered) return;
  cleanupRegistered = true;

  process.on('exit', () => {
    leaveAltScreen();
  });

  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    process.on(sig, () => {
      leaveAltScreen();
      // Re-raise default behaviour: exit with conventional signal code.
      process.exit(sig === 'SIGINT' ? 130 : 143);
    });
  }

  process.on('uncaughtException', (err) => {
    leaveAltScreen();
    // eslint-disable-next-line no-console
    console.error(err);
    process.exit(1);
  });
}
