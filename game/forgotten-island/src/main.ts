import "./style.css";
import { Game } from "@/core/Game";

function reportFatalError(message: string): void {
    console.error("THE FORGOTTEN ISLAND fatal error:", message);
    const label = document.getElementById("loading-label");
    const screen = document.getElementById("loading-screen");
    // Surface the error even if we're well past the boot screen (e.g. a crash
    // during gameplay): re-show the loading overlay with the error message
    // instead of leaving the user staring at a frozen/blank canvas.
    if (screen) screen.classList.remove("hidden");
    if (label) label.textContent = `Error: ${message}`;
}

// Catch anything that throws outside of boot()'s own try/catch too -- e.g. a
// runtime error thrown from inside the Babylon render loop (requestAnimationFrame
// callbacks aren't covered by a surrounding promise chain) or from a DOM event
// listener. Without this, such an error would fail completely silently and the
// last-shown screen (often still the loading screen) would just sit there forever
// with no indication anything went wrong.
window.addEventListener("error", (e) => {
    reportFatalError(e.message || String(e.error));
});
window.addEventListener("unhandledrejection", (e) => {
    reportFatalError((e.reason && e.reason.message) || String(e.reason));
});

const canvas = document.getElementById("render-canvas") as HTMLCanvasElement;
const game = new Game(canvas);
game.boot().catch((err) => {
    reportFatalError(err?.message ?? String(err));
});
