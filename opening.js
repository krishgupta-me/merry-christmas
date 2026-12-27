const $ = id => document.getElementById(id);
const gate = $('gate'), tv = $('tv'), go = $('go'), message = $('msg');
const Audio = window.AudioContext || window.webkitAudioContext;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const direct = !!location.hash || !!window.__test;
let ready = false;
let failure = '';
let updatesSound = () => {};
export const openingSound = {enabled: !!Audio, started: false, context: null, score: direct};

export function bindOpeningSound(update) {
  updatesSound = update;
  if (openingSound.started) update(openingSound);
}

export function startOpeningSound() {
  openingSound.started = true;
  if (openingSound.enabled && !openingSound.context) {
    try {
      openingSound.context = new Audio();
    } catch {
      openingSound.enabled = false;
    }
  }
  const context = openingSound.context;
  if (openingSound.enabled && context && context.state !== 'running') context.resume().catch(() => {});
  updatesSound(openingSound);
}

export function toggleOpeningSound() {
  if (!Audio) return;
  openingSound.enabled = !openingSound.enabled;
  startOpeningSound();
}

gate.addEventListener('click', () => {
  if (!openingSound.started) startOpeningSound();
});

function updateGate() {
  go.hidden = !ready;
  message.hidden = ready;
  message.textContent = failure || 'The lanterns are still coming on…';
}

let continueFromCRT = () => {};
export function openingReady() {
  ready = true;
  gate.classList.add('ready');
  go.firstElementChild.textContent = location.hash === '#cabin' ? 'Step inside' : 'Follow the lanterns';
  updateGate();
  continueFromCRT();
}

export function openingFailed(detail) {
  if (ready) return;
  failure = detail;
  $('bar').hidden = true;
  updateGate();
  continueFromCRT();
}

const letter = [
  `*A LITTLE SOMETHING FOR YOU*

Hey, you. Merry Christmas, my favourite person.`,
  'Six months. Half a year of silly conversations, little moments, and memories I keep coming back to.',
  'I made you this little corner of the world to keep a few of our memories and tell you how much you mean to me.',
  `Here’s to our first six months, our Christmas together, and all the little moments still waiting for us.

*I love you. ♡*
— Krish`,
  'Dear Santa, I think I already got my favourite gift this year.',
];

let typingNoise, lastKeyAt = -Infinity;
function crtKey(progress) {
  const {context, enabled} = openingSound;
  if (!enabled || context?.state !== 'running') return;
  const t = context.currentTime;
  if (t - lastKeyAt < .043) return;
  lastKeyAt = t;
  if (!typingNoise) {
    typingNoise = context.createBuffer(1, Math.ceil(context.sampleRate * .042), context.sampleRate);
    const samples = typingNoise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const key = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
  key.buffer = typingNoise;
  filter.type = 'bandpass';
  filter.frequency.value = 950 + Math.random() * 450;
  filter.Q.value = .65;
  const fade = Math.max(.12, Math.min(1, (1 - progress) / .3));
  gain.gain.setValueAtTime(.0001, t);
  gain.gain.linearRampToValueAtTime(.20 * fade, t + .003);
  gain.gain.linearRampToValueAtTime(.052 * fade, t + .016);
  gain.gain.exponentialRampToValueAtTime(.0001, t + .040);
  key.connect(filter).connect(gain).connect(context.destination);
  key.start(t);
}

function crtChime() {
  const {context, enabled} = openingSound;
  if (!enabled || !context) return;
  const t = context.currentTime;
  for (const [frequency, delay, volume] of [[196, 0, .022], [293.66, .12, .012]]) {
    const note = context.createOscillator(), gain = context.createGain();
    const start = t + delay;
    note.frequency.value = frequency;
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + .035);
    gain.gain.exponentialRampToValueAtTime(.0001, start + .65);
    note.connect(gain).connect(context.destination);
    note.start(start);
    note.stop(start + .66);
  }
}

function showCRT() {
  const ink = tv.querySelector('.ink'), screen = tv.querySelector('.screen'), monitor = tv.querySelector('.monitor');
  const dark = tv.querySelector('.dark'), glass = tv.querySelector('.glass');
  const typed = $('typed'), ahead = $('ahead'), next = $('tv-next'), previous = $('tv-back'), skip = $('tv-skip'), status = $('tv-status');
  let page = 0, position = 0, characters = [], emphasis = false, timer = 0, phase = 'invitation';
  let returnFocus = false;

  function append(character) {
    if (character === '*') {
      emphasis = !emphasis;
      if (emphasis) typed.append(document.createElement('b'));
    } else {
      (emphasis ? typed.lastElementChild : typed).append(character);
    }
  }

  function showRest() {
    clearTimeout(timer);
    while (position < characters.length) append(characters[position++]);
    ahead.textContent = '';
    phase = 'reading';
  }

  function typeNext() {
    while (characters[position] === '*') append(characters[position++]);
    if (position === characters.length) return showRest();
    const character = characters[position++];
    append(character);
    if (!/\s/.test(character)) crtKey(position / characters.length);
    if (/\s/.test(character) || position === 1) {
      let end = position;
      while (end < characters.length && !/[\s*]/.test(characters[end])) end++;
      ahead.textContent = characters.slice(position, end).join('');
    } else {
      ahead.textContent = ahead.textContent.slice(character.length);
    }
    const pause = character === '\n' ? 190 : /[.!?]/.test(character) ? 310 : /[,—]/.test(character) ? 130 : 24;
    timer = setTimeout(typeNext, pause);
  }

  function showPage() {
    clearTimeout(timer);
    typed.textContent = '';
    ahead.textContent = '';
    position = 0;
    emphasis = false;
    characters = [...letter[page]];
    $('tvread').textContent = letter[page].replace(/\*/g, '');
    previous.hidden = page === 0;
    const finalPage = page === letter.length - 1;
    next.textContent = finalPage ? 'Look inside' : 'Continue';
    if (openingSound.score !== finalPage) {
      openingSound.score = finalPage;
      updatesSound(openingSound);
    }
    if (reducedMotion) showRest();
    else {
      phase = 'typing';
      timer = setTimeout(typeNext, 160);
    }
  }

  function finish() {
    tv.hidden = true;
    tv.inert = true;
    gate.inert = false;
    document.body.classList.remove('tv');
    updateGate();
    if (returnFocus) (ready ? go : $('letter-title')).focus({preventScroll: true});
  }

  async function openScreen() {
    phase = 'transition';
    tv.inert = true;
    try {
      if (reducedMotion || !ready || !tv.animate) {
        if (ready) crtChime();
        if (tv.animate) await tv.animate([{opacity: 1}, {opacity: 0}], {duration: 600, fill: 'forwards'}).finished;
        return;
      }

      ink.style.opacity = 0;
      await new Promise(resolve => setTimeout(resolve, 750));
      crtChime();
      await dark.animate([
        {opacity: 1}, {opacity: .55, offset: .10}, {opacity: .92, offset: .17},
        {opacity: .35, offset: .34}, {opacity: .5, offset: .42}, {opacity: 0},
      ], {duration: 1500, fill: 'forwards'}).finished;
      await new Promise(resolve => setTimeout(resolve, 900));

      const frame = monitor.getBoundingClientRect(), picture = screen.getBoundingClientRect();
      const zoom = Math.max(innerWidth / picture.width, innerHeight / picture.height) * 1.14;
      const originX = picture.left + picture.width / 2 - frame.left;
      const originY = picture.top + picture.height / 2 - frame.top;
      monitor.style.transformOrigin = `${originX}px ${originY}px`;
      glass.animate([{opacity: 1}, {opacity: 1, offset: .45}, {opacity: 0}], {duration: 3000, fill: 'forwards'});
      const x = innerWidth / 2 - frame.left - originX, y = innerHeight / 2 - frame.top - originY;
      const frames = Array.from({length: 25}, (_, index) => {
        const t = index / 24, eased = t * t * (3 - 2 * t), scale = Math.pow(zoom, eased);
        const offset = (scale - 1) / (zoom - 1);
        return {transform: `translate(${x * offset}px,${y * offset}px) scale(${scale})`};
      });
      await monitor.animate(frames, {duration: 3000, fill: 'forwards'}).finished;
    } catch (error) {
      console.debug('CRT transition ended early', error);
    } finally {
      finish();
    }
  }

  function enter() {
    clearTimeout(timer);
    if (phase === 'waiting' || phase === 'transition') return;
    phase = 'waiting';
    status.hidden = false;
    status.textContent = 'Lighting the lanterns…';
    if (ready || failure) openScreen();
  }

  continueFromCRT = () => {
    if (phase === 'waiting') openScreen();
  };

  function advance(event, bypass = false) {
    if (!openingSound.started) startOpeningSound();
    returnFocus = event.detail === 0;
    if (phase === 'waiting' || phase === 'transition') return;
    if (bypass) return enter();
    if (phase === 'invitation') return showPage();
    if (phase === 'typing') return showRest();
    if (page === letter.length - 1) return enter();
    page++;
    showPage();
  }

  next.onclick = event => advance(event);
  skip.onclick = event => advance(event, true);
  previous.onclick = () => {
    if (!page || phase === 'transition' || phase === 'waiting') return;
    page--;
    if (!page) next.focus({preventScroll: true});
    showPage();
  };
  tv.addEventListener('click', event => {
    if (!event.target.closest('button')) advance(event);
  });

  gate.inert = true;
  document.body.classList.add('tv');
  tv.hidden = false;
  const invitation = document.createElement('b');
  invitation.textContent = letter[0].split('*')[1];
  typed.append(invitation);
  $('tvread').textContent = invitation.textContent;
  next.textContent = 'Read the letter';
}

updateGate();
if (direct) {
  gate.inert = false;
  if (location.hash === '#cabin') {
    $('letter-title').textContent = 'Come inside.';
    $('letter-copy').textContent = 'There’s a light on for you.';
  }
} else {
  showCRT();
}
