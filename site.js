const root = document.documentElement;
const night = document.querySelector('#night');
const menu = document.querySelector('#menu');
const navigation = document.querySelector('#navigation');

function updateThemeControls() {
  const dark = root.hasAttribute('data-night');
  night.setAttribute('aria-pressed', dark);
  night.title = dark ? 'Switch to day mode' : 'Switch to night mode';
  document.querySelector('meta[name="theme-color"]').content = getComputedStyle(root).getPropertyValue('--sky').trim();
}

function toggleTheme() {
  root.toggleAttribute('data-night');
  updateThemeControls();
  try {
    localStorage.setItem('coast', root.hasAttribute('data-night') ? 'night' : 'sunset');
  } catch {}
}

updateThemeControls();
night.addEventListener('click', () => {
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.startViewTransition(toggleTheme);
  } else {
    toggleTheme();
  }
});

function closeMenu() {
  if (menu.getAttribute('aria-expanded') === 'true') menu.setAttribute('aria-expanded', 'false');
}

menu.addEventListener('click', () => {
  const open = menu.getAttribute('aria-expanded') === 'false';
  menu.setAttribute('aria-expanded', open);
  if (open) navigation.querySelector('a').focus({ preventScroll: true });
});

document.addEventListener('click', event => {
  if (!menu.contains(event.target)) closeMenu();
});
document.addEventListener('focusin', event => {
  if (!navigation.contains(event.target) && event.target !== menu) closeMenu();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menu.focus();
  }
});

document.querySelector('.controls').hidden = false;

const music = document.querySelector('#music');
const piano = document.querySelector('.piano');

if (window.AudioContext) {
  piano.hidden = false;
  setupAudio();
} else {
  music.hidden = true;
}

function setupAudio() {
  let audio, tone, accompaniment, timer;

  // Both the melody and the playable keys use the same soft electric piano sound.
  function startAudio() {
    if (!audio) {
      audio = new AudioContext();
      tone = audio.createPeriodicWave([0, 0, 0, 0, 0, 0], [0, 1, .23, .09, .06, .015]);
    }
    if (audio.state === 'suspended') audio.resume();
  }

  function playNote(pitch, time, volume, output) {
    const oscillator = audio.createOscillator();
    const envelope = audio.createGain();
    oscillator.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
    oscillator.setPeriodicWave(tone);
    envelope.gain.setValueAtTime(0, time);
    envelope.gain.linearRampToValueAtTime(volume, time + .02);
    envelope.gain.exponentialRampToValueAtTime(.0001, time + 3.3);
    oscillator.connect(envelope).connect(output);
    oscillator.start(time);
    oscillator.stop(time + 3.4);
  }

  piano.querySelectorAll('button').forEach((key, index) => {
    key.addEventListener('click', () => {
      startAudio();
      playNote(60 + index, audio.currentTime, .18, audio.destination);
      key.classList.add('pressed');
      setTimeout(() => key.classList.remove('pressed'), 160);
    });
  });

  const bars = [
    [41, 60, 64, 69, 72, 0, 76, 74],
    [40, 59, 64, 67, 72, 0, 67, 0],
    [38, 57, 60, 65, 69, 0, 72, 0],
    [43, 59, 62, 67, 0, 65, 64, 62],
    [41, 60, 64, 69, 72, 0, 79, 0],
    [45, 60, 64, 67, 76, 0, 72, 71],
    [38, 57, 60, 65, 69, 0, 67, 65],
    [43, 55, 62, 0, 64, 0, 0, 0]
  ];

  function toggleMusic() {
    if (accompaniment) {
      clearInterval(timer);
      accompaniment.gain.setTargetAtTime(0, audio.currentTime, .04);
      accompaniment = null;
    } else {
      startAudio();
      accompaniment = audio.createGain();
      accompaniment.connect(audio.destination);
      let bar = 0;
      let next = audio.currentTime;
      function schedule() {
        if (next > audio.currentTime + .5) return;
        next = Math.max(next, audio.currentTime);
        bars[bar].forEach((pitch, step) => {
          if (pitch) playNote(pitch, next + step * .42, step === 0 ? .105 : .065, accompaniment);
        });
        next += 8 * .42;
        bar = (bar + 1) % bars.length;
      }
      schedule();
      timer = setInterval(schedule, 250);
    }
    music.setAttribute('aria-pressed', Boolean(accompaniment));
    music.title = accompaniment ? 'Stop music' : 'Play music';
  }

  music.addEventListener('click', toggleMusic);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && accompaniment) toggleMusic();
  });
}

const lox = document.querySelector('#lox');
const source = lox.querySelector('input');
const treeView = lox.querySelector('.tree');

function showTree() {
  const { tree, errors } = parseLox(source.value);
  const nodes = [];

  (function place(node, depth, parent) {
    if (!node) return;
    const { start, lexeme } = node.token;
    const placed = {
      text: node.label === 'group' ? '( )' : lexeme,
      operator: node.children.length > 0,
      x: start + lexeme.length / 2,
      y: depth + .5,
      parent
    };
    nodes.push(placed);
    node.children.forEach(child => place(child, depth + 1, placed));
  })(tree, 0);

  const width = Math.max(1, source.value.length);
  const height = Math.max(1, ...nodes.map(node => node.y + .5));
  const lines = nodes.filter(node => node.parent).map(({ x, y, parent }) => `M${parent.x} ${parent.y}V${y - .5}H${x}V${y}`);
  treeView.style.width = `${width}ch`;
  treeView.style.height = `${height * 2.3}em`;
  treeView.innerHTML = `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" fill="none" shape-rendering="crispEdges"><path d="${lines.join('')}"/></svg>`;
  nodes.forEach(node => {
    const label = document.createElement('span');
    label.textContent = node.text;
    label.classList.toggle('operator', node.operator);
    label.style.left = `${node.x / width * 100}%`;
    label.style.top = `${node.y / height * 100}%`;
    treeView.append(label);
  });
  source.style.width = `calc(${width + 1}ch + 1.5em)`;
  lox.querySelector('output').textContent = tree ? printLox(tree) : errors.join('\n');
}

source.addEventListener('input', showTree);
lox.querySelectorAll('.examples button').forEach(button => button.addEventListener('click', () => {
  source.value = button.textContent;
  showTree();
}));
showTree();
lox.hidden = false;

const draft = document.querySelector('#draft .demo');
const picks = draft.querySelectorAll('button');
const replies = draft.querySelectorAll('tbody tr');

function showReplies(pick) {
  const odds = pick.dataset.odds.split(' ').map(Number);
  const worst = Math.min(...odds);
  const counter = replies[odds.indexOf(worst)].cells[0].textContent;
  picks.forEach(button => button.setAttribute('aria-pressed', button === pick));
  replies.forEach((row, i) => {
    row.cells[1].style.setProperty('--odds', odds[i] + '%');
    row.querySelector('span').textContent = odds[i] + '%';
  });
  draft.querySelector('[role="status"]').textContent = worst > 50
    ? `Even their best reply, ${counter}, leaves you with a ${worst}% chance to win.`
    : `If they pick ${counter}, your chance of winning drops to ${worst}%.`;
}

picks.forEach(pick => pick.addEventListener('click', () => showReplies(pick)));
showReplies(picks[0]);
draft.hidden = false;
