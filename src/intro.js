// The intro: the hook, before the chip (the user, 2026-12-13: an Apple-product-page feel, "a
// sense of awe"). One line at a time, scrolled: each line brightens as it nears the middle of
// the screen and dims as it leaves, over a dark photo that drifts more slowly than the text
// (parallax). At the last line the black falls away to show the live chip behind; scrolling on
// hands over to it. Shown once per browser (localStorage), with a "skip intro" link.
//
// The lines and their pictures are in index.html (#intro): a slide's data-bg names its picture.
// The text is the user's (docs/REWRITES.md, 10).

const SEEN = 'live6502.introSeen';
// For testing the first visit (the user, December 2026): true makes every load act as one: the
// intro plays, and main.js drops the URL's hash (the instruction, registers, RAM, view and
// selection all live there). Keep false in anything shared.
export const ALWAYS_FIRST_VISIT = false;
export const introSeen = () => {
  if (ALWAYS_FIRST_VISIT) return false;
  try { return localStorage.getItem(SEEN) === '1'; } catch { return false; }
};

// How quickly things fade with distance from the middle, in screen heights.
const TEXT_FADE = 1.8;   // a line is gone 0.55 of a screen from the middle
const BG_FADE = 1.25;    // its picture a little later, so pictures cross-fade under the words
const DRIFT = 9;         // vh the picture moves per screen scrolled: slower than the text
// The hand-over to the chip (the user): the scroll stops with "Welcome" in the middle (it's the
// last slide), the chip a little dark behind it, and a click anywhere ends the intro. ("Click and
// explore." under it says so.)
const WELCOME_DIM = 0.35;     // the black over the chip with "Welcome" in the middle
const WELCOME_RISE = 0.6;     // screens below the middle where the black is still full
const WELCOME_HERE = 0.05;    // "Welcome" this near the middle (screens) counts as arrived

export function runIntro(onDone) {
  const intro = document.getElementById('intro'), scroller = intro.querySelector('.scroller');
  const slides = [...intro.querySelectorAll('.slide')];
  const bgs = new Map([...intro.querySelectorAll('.bg')].map(b => [b.dataset.bg, b]));
  const welcome = intro.querySelector('.slide.welcome');
  intro.hidden = false;
  scroller.focus();   // so the keys (space, arrows, page down) scroll it

  let done = false, arrived = false;   // arrived: "Welcome" is in the middle (frame())
  function finish() {
    if (done) return;
    done = true;
    try { localStorage.setItem(SEEN, '1'); } catch {}
    intro.classList.add('leaving');
    setTimeout(() => { intro.hidden = true; }, 900);
    onDone();
  }

  function frame() {
    if (done) return;
    const vh = innerHeight, middle = vh / 2;
    const dist = el => { const r = el.getBoundingClientRect(); return (r.top + r.height / 2 - middle) / vh; };
    const shown = new Map();   // bg -> how much
    const dw = dist(welcome);
    for (const s of slides) {
      const d = dist(s);
      const text = s.querySelector('p');
      if (text) {
        text.style.opacity = Math.max(0, 1 - Math.abs(d) * TEXT_FADE);
        text.style.transform = `translateY(${d * -6}vh) scale(${1 - Math.abs(d) * 0.04})`;
      }
      const bg = bgs.get(s.dataset.bg);
      if (bg) {
        shown.set(bg, Math.max(shown.get(bg) ?? 0, Math.max(0, 1 - Math.abs(d) * BG_FADE)));
        bg.style.transform = `translateY(${d * DRIFT}vh) scale(1.08)`;
      }
    }
    for (const bg of bgs.values()) bg.style.opacity = shown.get(bg) ?? 0;
    // The black falls away as "Welcome" rises, to WELCOME_DIM with it in the middle.
    intro.style.backgroundColor = `rgba(0,0,0,${WELCOME_DIM + (1 - WELCOME_DIM) * Math.min(1, Math.max(0, dw) / WELCOME_RISE)})`;
    arrived = dw < WELCOME_HERE;
    intro.classList.toggle('arrived', arrived);
    intro.querySelector('.hint').style.opacity = Math.max(0, 1 - scroller.scrollTop / (vh * 0.3));
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  intro.querySelector('.skip').addEventListener('click', finish);

  // The ⓘ popups: a card over the intro; a click outside it, the ×, or Esc closes it.
  const cards = intro.querySelector('.info-cards');
  const close = () => { cards.hidden = true; scroller.focus(); };
  intro.addEventListener('click', (e) => {
    const b = e.target.closest('.info');
    if (b) {
      for (const c of cards.querySelectorAll('.card')) c.classList.toggle('open', c.dataset.info === b.dataset.info);
      cards.hidden = false;
      cards.querySelector('.card.open').scrollTop = 0;
      return;
    }
    if (!cards.hidden && (e.target === cards || e.target.closest('.close'))) close();
    // At "Welcome", a click anywhere (but skip, which finishes anyway) goes over to the chip.
    else if (arrived && cards.hidden) finish();
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !cards.hidden) close(); });
}
