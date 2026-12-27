const gate = document.getElementById('gate');
const title = document.getElementById('letter-title');
const copy = document.getElementById('letter-copy');
const sign = document.getElementById('letter-sign');
const words = document.getElementById('letter-words');
const next = document.getElementById('letter-next');
const back = document.getElementById('letter-back');
const go = document.getElementById('go');
const message = document.getElementById('msg');
const sound = document.getElementById('letter-sound');
const soundState = sound.querySelector('span');
const Audio = window.AudioContext || window.webkitAudioContext;

const letter = [
  {
    title: 'I left a light on for you.',
    copy: 'There’s a little something waiting for you at the end of this path.',
    next: 'Read the letter',
  },
  {
    title: 'Hey, you.',
    copy: 'Merry Christmas, my favourite person. Somehow it’s already been six months of silly conversations, little moments, and memories I keep coming back to.',
    next: 'Continue',
  },
  {
    title: 'I wanted somewhere to keep it all.',
    copy: 'Somewhere to put a few of our memories, say the things I don’t always know how to say, and remind you how much you mean to me. So I made you this little corner of the world.',
    next: 'Continue',
  },
  {
    title: 'I love you.',
    copy: 'Here’s to our first six months, our Christmas together, and all the little moments still waiting for us.',
    sign: 'Your favourite person (hopefully), Krish',
    next: 'One more thing',
  },
  {
    title: 'Dear Santa,',
    copy: 'I think I already got my favourite gift this year.',
  },
];

const direct = !!location.hash || !!window.__test;
let page = 0;
let ready = false;
let failure = '';
let updatesSound = () => {};
export const openingSound = {
  enabled: !!Audio,
  started: false,
  context: null,
};

export function bindOpeningSound(update) {
  updatesSound = update;
  if (openingSound.started) update(openingSound);
}

function updateSound() {
  if (openingSound.enabled && !openingSound.context) {
    try {
      openingSound.context = new Audio();
    } catch {
      openingSound.enabled = false;
      sound.hidden = true;
    }
  }
  const context = openingSound.context;
  if (openingSound.enabled && context && context.state !== 'running') context.resume().catch(() => {});
  sound.setAttribute('aria-pressed', String(openingSound.enabled));
  soundState.textContent = openingSound.enabled ? 'on' : 'off';
  updatesSound(openingSound);
}

export function startOpeningSound() {
  openingSound.started = true;
  updateSound();
}

export function toggleOpeningSound() {
  if (!Audio) return;
  openingSound.enabled = !openingSound.enabled;
  startOpeningSound();
}

sound.hidden = !Audio;
sound.onclick = toggleOpeningSound;

function updateActions() {
  const final = direct || page === letter.length - 1;
  next.hidden = final;
  go.hidden = !final || !ready;
  back.hidden = direct || !page;
  message.hidden = !failure && (!final || ready);
  message.textContent = failure || 'The lanterns are still coming on…';
}

function showPage(animate = true) {
  const beat = direct ? {title: 'Come inside.', copy: 'There’s a light on for you.'} : letter[page];
  words.classList.remove('reveal');
  const wordCount = beat.title.split(/\s+/).length;
  words.style.setProperty('--letter-pause', Math.min(520, 140 + wordCount * 30) + 'ms');
  title.textContent = beat.title;
  copy.textContent = beat.copy;
  sign.textContent = beat.sign || '';
  sign.hidden = !beat.sign;
  next.firstElementChild.textContent = beat.next || '';
  gate.scrollTop = 0;
  if (animate) {
    // Restart the entrance when going back to a passage as well as when moving forward.
    void words.offsetWidth;
    words.classList.add('reveal');
  }
  updateActions();
}

next.onclick = () => {
  if (!openingSound.started) startOpeningSound();
  page++;
  showPage();
  if (!next.hidden) return;
  if (!go.hidden) go.focus({preventScroll: true});
  else title.focus({preventScroll: true});
};

back.onclick = () => {
  page--;
  showPage();
  if (back.hidden) next.focus({preventScroll: true});
};

export function openingReady() {
  ready = true;
  gate.classList.add('ready');
  go.firstElementChild.textContent = location.hash === '#cabin' ? 'Step inside' : 'Follow the lanterns';
  updateActions();
}

export function openingFailed(detail) {
  if (ready) return;
  failure = detail;
  document.getElementById('bar').hidden = true;
  updateActions();
}

showPage(false);
