const HOLD = [
  ['left', 'ArrowLeft', '◀'],
  ['right', 'ArrowRight', '▶'],
  ['brake', 'ArrowDown', 'Արգելակ'],
  ['gas', 'ArrowUp', 'Գազ']
];
const TAP = [
  ['KeyO', 'Դուռ (O)'],
  ['KeyD', 'Առաջ (D)'],
  ['KeyR', 'Հետ (R)'],
  ['Space', 'Կանգ. արգ.'],
  ['KeyQ', '⬅ (Q)'],
  ['KeyE', '(E) ➡'],
  ['KeyL', 'Լույս (L)'],
  ['KeyJ', 'Կոնդ. (J)'],
  ['KeyC', 'Տեսք (C)'],
  ['KeyK', 'Ավտո (K)']
];

export function isTouchDevice() {
  return location.search.includes('touch=1') || ((navigator.maxTouchPoints || 0) > 0 && window.matchMedia('(pointer: coarse)').matches);
}

function send(type, code, shiftKey) {
  window.dispatchEvent(new KeyboardEvent(type, { code, key: code, shiftKey: shiftKey === true, bubbles: true, cancelable: true }));
}

function make(tag, className, parent, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) {
    node.textContent = text;
  }
  parent.appendChild(node);
  return node;
}

export function createTouch(root, isActive) {
  document.documentElement.classList.add('yt-touch');
  const box = make('div', 'yt-tc', root);
  const held = new Map();

  function release(code) {
    const node = held.get(code);
    if (!node) {
      return;
    }
    held.delete(code);
    node.classList.remove('is-down');
    send('keyup', code);
  }

  function releaseAll() {
    [...held.keys()].forEach(release);
  }

  function holdButton(node, code) {
    node.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      node.setPointerCapture(event.pointerId);
      node.classList.add('is-down');
      held.set(code, node);
      send('keydown', code);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((name) => node.addEventListener(name, () => release(code)));
  }

  HOLD.forEach(([name, code, text]) => holdButton(make('button', `yt-tc-hold yt-tc-${name}`, box, text), code));
  const bar = make('div', 'yt-tc-bar', box);
  holdButton(make('button', 'yt-tc-tap', bar, 'Ազդանշան'), 'KeyH');
  TAP.forEach(([code, text]) => {
    const node = make('button', 'yt-tc-tap', bar, text);
    node.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      send('keydown', code, code === 'KeyD');
      send('keyup', code);
    });
  });
  root.addEventListener('pointerdown', (event) => {
    const option = event.target.closest ? event.target.closest('.yt-ask-option') : null;
    if (!option) {
      return;
    }
    event.preventDefault();
    const code = `Digit${[...option.parentNode.children].indexOf(option) + 1}`;
    send('keydown', code);
    send('keyup', code);
  });
  const turn = make('div', 'yt-tc-turn', root, 'Շրջիր հեռախոսը հորիզոնական');
  box.addEventListener('contextmenu', (event) => event.preventDefault());
  document.addEventListener('gesturestart', (event) => event.preventDefault());
  window.addEventListener('blur', releaseAll);

  let shown = null;
  setInterval(() => {
    const on = isActive() === true;
    if (on === shown) {
      return;
    }
    shown = on;
    box.classList.toggle('is-on', on);
    turn.classList.toggle('is-on', on);
    if (!on) {
      releaseAll();
    }
  }, 150);
}
