const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const languages = ['en', 'pl', 'es'];
let lang = 0;
try {
  lang = Math.max(0, languages.indexOf(localStorage.getItem('wire.language')));
} catch { /* Storage is optional when opening a local file. */ }

function t(key, fields = {}) {
  const value = words[key][lang];
  return typeof value === 'string'
    ? value.replace(/\{(\w+)\}/g, (_, field) => fields[field])
    : value;
}

function number(value) {
  return value.toLocaleString(languages[lang], {minimumFractionDigits: 1, maximumFractionDigits: 1});
}

const experiment = $('.experiment');
const buttons = all('.tool');
const [bottom, topWire] = buttons;
const gaps = new Set();
let phase = 0;
let pending;
let page = 0;

function renderWire() {
  const on = !gaps.size;
  experiment.classList.toggle('off', !on);
  $('.status strong').textContent = t(on ? 'lit' : 'dark');
  const message = phase < 3 ? phase : [5, 3, 4][gaps.size];
  $('#observation').textContent = t('watching')[message];
  topWire.hidden = phase < 2;
  bottom.hidden = phase === 2;
  for (const button of buttons) {
    const wire = button.dataset.wire;
    const broken = gaps.has(wire);
    const segment = document.getElementById(wire);
    segment.classList.toggle('broken', broken);
    segment.classList.remove('mending');
    button.classList.remove('drawing', 'eraser', 'busy');
    button.classList.toggle('repair', broken);
    const prompt = t(broken ? 'draw' : phase === 2 ? 'other' : 'erase');
    button.querySelector('.hint span').textContent = prompt;
    button.setAttribute('aria-label', prompt + '. ' + t(wire));
  }
  $('#notes').hidden = $('#explain').hidden = phase < 3;
  $('.diagram').classList.toggle('active', on && phase === 3);
}

function changeWire(button) {
  if (pending || button.hidden || page !== 0) return;
  const wire = button.dataset.wire;
  const restoring = gaps.has(wire);
  function finish() {
    pending = null;
    if (restoring) gaps.delete(wire);
    else gaps.add(wire);
    const moveFocus = phase === 1 && bottom.matches(':focus-visible');
    phase = Math.min(3, phase + 1);
    renderWire();
    if (moveFocus) topWire.focus();
  }
  if (reducedMotion.matches) return finish();
  button.classList.add('busy', restoring ? 'drawing' : 'eraser');
  if (restoring) document.getElementById(wire).classList.add('mending');
  pending = setTimeout(finish, restoring ? 380 : 330);
}
buttons.forEach(button => button.onclick = () => changeWire(button));
$('#restart').onclick = () => {
  clearTimeout(pending);
  pending = null;
  phase = 0;
  gaps.clear();
  renderWire();
  bottom.focus({preventScroll:true});
  window.scrollTo(0, 0);
};

// The meters always read the same series current, even with a gap.
let prediction = null;
let cut = false;
let adjusted = false;
function renderMeters() {
  const volts = Number($('#voltage').value);
  const {amps, watts} = circuit.meter(volts, cut);
  experiment.classList.toggle('off', cut);
  experiment.style.setProperty('--brightness', 0.18 + 0.82 * watts / 1.6);
  $('#lower').classList.toggle('broken', cut);
  $('#upper').classList.remove('broken');
  $('.diagram').classList.remove('active');
  for (const side of ['before','after']) {
    const meter = $('.' + side);
    const reading = side === 'after' && !prediction ? '?' : number(amps);
    meter.textContent = reading + ' A';
    meter.setAttribute('aria-label', t(side) + ' ' + meter.textContent);
  }
  $('#guess').hidden = !!prediction;
  $('#bench').hidden = !prediction;
  $('#volts').textContent = volts + ' V';
  $('#cut').textContent = t(cut ? 'fix' : 'cut');
  $('#verdict').textContent = t(adjusted ? 'track' : prediction === 'same' ? 'match' : 'surprise', {amps:number(amps)});
  $('#watt').textContent = t(cut ? 'openLoop' : 'power', {watts:number(watts), volts});
}
all('[data-answer]').forEach(button => button.onclick = () => {
  const keyboard = button.matches(':focus-visible');
  prediction = button.dataset.answer;
  renderMeters();
  if (keyboard) $('#voltage').focus();
});
$('#voltage').oninput = () => { adjusted = true; renderMeters(); };
$('#cut').onclick = () => { adjusted = true; cut = !cut; renderMeters(); };

// The one remaining wire joins the negative terminal to the threaded shell.
// The only thing that changes is the connection at the tip.
let predictionOne = null;
let contact = 'gap';
let contactTimer;
const samplesTried = new Set();

function renderContact() {
  const rig = $('.contact-rig');
  const on = !contactTimer && circuit.conducts(contact);
  rig.classList.toggle('busy', !!contactTimer);
  rig.dataset.contact = contact;
  rig.classList.toggle('off', !on);
  $('.gap-label').textContent = t(contact);
  $('#oneGuess').hidden = !!predictionOne;
  $('#oneTry').hidden = !predictionOne;
  for (const button of all('[data-material]')) {
    button.setAttribute('aria-pressed', button.dataset.material === contact);
  }
  if (contactTimer) {
    $('#oneResult').textContent = '';
    $('#oneCopy').textContent = '';
    return;
  }
  $('#oneResult').textContent = t(on ? 'lit' : 'dark');
  const crossed = samplesTried.has('paper') && samplesTried.has('foil');
  const initial = samplesTried.size === 1 && contact === 'touch';
  $('#oneCopy').textContent = initial
    ? t(predictionOne === 'yes' ? 'rightTouch' : 'unexpectedTouch')
    : t('materials')[contact];
  $('#oneConclusion').hidden = !crossed;
}
function makeContact(material) {
  clearTimeout(contactTimer);
  contactTimer = null;
  // Close the gap visually before indicating any current.
  if (!reducedMotion.matches && contact === 'gap' && material === 'touch') {
    contactTimer = setTimeout(() => {
      contactTimer = null;
      renderContact();
    }, 240);
  }
  contact = material;
  samplesTried.add(material);
  renderContact();
}
all('[data-pick]').forEach(button => button.onclick = () => {
  const keyboard = button.matches(':focus-visible');
  predictionOne = button.dataset.pick;
  makeContact('touch');
  if (keyboard) $('[data-material="touch"]').focus();
});
all('[data-material]').forEach(button => button.onclick = () => makeContact(button.dataset.material));

// Switches are numbered from 1 on paper. In the model each uses one bit.
const tasks = [
  {start:6, locks:1, solved: mask => !!(circuit.lights(mask) & 1)},
  {start:31, locks:0, solved: mask => circuit.lights(mask) === 5},
  {start:7, locks:0, solved: mask => circuit.lights(mask) === 7 && circuit.count(mask & 7) === 1},
  {start:0, locks:0, solved: () => false}, // A bridge cannot ground two isolated nodes.
  {start:7, locks:0, solved: () => false}, // Requires an explicit failure test.
  {start:31, locks:0, solved: () => false} // Identify a hidden fault by elimination.
];
let level = 0;
const faultLevel = tasks.length - 1;
let fault;
let suspects;
function newFault() {
  const others = [0,1,2,3,4].filter(i => i !== fault);
  fault = others[Math.floor(Math.random() * others.length)];
  suspects = [0,1,2,3,4];
}
let draft = {start: 1, locks: 2, goal: 7};
let editing = true;
const newTrial = start => ({mask:start, moves:0, hint:false, tested:false, passed:false});
let trial = newTrial(tasks[0].start);
let custom = newTrial(draft.start);
let selectedLamp = null;
const lamps = ['A','B','C'];
const names = mask => lamps.filter((_, i) => mask & (1 << i)).join(', ') || t('none');
const bit = (mask, i) => !!(mask & (1 << i));
const current = () => page === 2 ? trial : custom;

function buildBoard() {
  for (let i = 0; i < 5; i++) {
    if (i < 3) {
      const lamp = document.createElement('div');
      lamp.className = 'branch';
      lamp.innerHTML = '<button class="lamp"><b>' + lamps[i] + '</b><small></small></button>';
      lamp.querySelector('button').onclick = () => {
        selectedLamp = selectedLamp === i ? null : i;
        renderNetwork();
      };
      $('#lamps').append(lamp);
    }
    const sw = document.createElement('button');
    sw.className = 'link s' + (i + 1);
    sw.innerHTML = '<span class="lever"></span><b>' + (i + 1) + '</b><small>×</small>';
    sw.onclick = () => toggle(i);
    $('#links').append(sw);
    for (const group of i < 3 ? ['targets','locks'] : ['locks']) {
      const pick = document.createElement('button');
      pick.textContent = group === 'targets' ? lamps[i] : i + 1;
      pick.onclick = () => {
        const prop = group === 'targets' ? 'goal' : 'locks';
        draft[prop] ^= 1 << i;
        renderNetwork();
      };
      $('#' + group).append(pick);
    }
  }
}

function toggle(i) {
  const state = current();
  if (page === 4 && editing) {
    draft.start ^= 1 << i;
  } else {
    state.mask ^= 1 << i;
    state.moves++;
    state.hint = state.tested = false;
    if (page === 2 && level === 4) state.passed = false;
    if (page === 2 && level === faultLevel) {
      const reading = circuit.lights(state.mask & ~(1 << fault));
      suspects = circuit.diagnose(suspects, state.mask, reading);
      state.passed = suspects.length === 1;
    } else if (page === 2 && tasks[level].solved(state.mask)) state.passed = true;
    if (page === 4) state.passed = circuit.lights(state.mask) === draft.goal;
  }
  renderNetwork();
}

function taskMessage() {
  const {mask, passed, tested, hint} = trial;
  if (level === faultLevel) {
    if (passed) return t('solvedFault',{n:fault + 1});
    if (hint) return t('faultHint');
    return '';
  }
  if (hint) return t('clues')[level];
  if (level === 4 && tested) {
    if (circuit.count(mask) > 4) return t('tooMany');
    const fail = circuit.weakLink(mask);
    if (fail) return t('fail', {n:fail.n, names:names(fail.lost)});
  }
  if (passed && (level >= 3 || tasks[level].solved(mask))) return t('wins')[level];
  return '';
}

function renderNetwork() {
  const designing = page === 4 && editing;
  const state = current();
  const findingFault = page === 2 && level === faultLevel;
  const concealed = findingFault && !state.passed;
  const switches = designing ? draft.start : state.mask;
  const mask = findingFault ? switches & ~(1 << fault) : switches;
  const locked = findingFault && !concealed ? 1 << fault : page === 2 ? tasks[level].locks : draft.locks;
  const light = circuit.lights(mask);
  $('#tasks').hidden = designing;
  $('#design').hidden = $('#builder').hidden = !designing;
  $('#play').hidden = designing;
  $('.taskline').hidden = page === 4;
  $('#goal').textContent = findingFault ? t('fault') : page === 2 ? t('goals')[level] : t('want', {names:names(draft.goal)});
  $('#prevTask').disabled = level === 0;
  $('#nextTask').disabled = level === tasks.length - 1;
  $('#prevTask').setAttribute('aria-label', t('back'));
  $('#nextTask').setAttribute('aria-label', t('advance'));
  $('#taskNum').textContent = t('puzzle') + ' ' + (level + 1) + ' / ' + tasks.length;
  const path = selectedLamp === null || concealed ? null : circuit.path(mask, selectedLamp);
  const selected = lamps[selectedLamp];
  $('#route').textContent = concealed ? t('suspects') + ' · ' + suspects.map(i => i + 1).join(', ')
    : selectedLamp === null ? t('selectLamp') : path
    ? t('route') + '  + → ' + selected + ' → ' + path.join(' → ') + ' → −'
    : t('noRoute', {lamp:selected});
  all('.branch').forEach((lamp, i) => {
    lamp.querySelector('button').disabled = concealed;
    lamp.querySelector('button').setAttribute('aria-pressed', selectedLamp === i);
    lamp.classList.toggle('lit', bit(light, i));
    lamp.querySelector('small').textContent = t(bit(light, i) ? 'on' : 'off');
  });
  all('.link').forEach((sw, i) => {
    const closed = bit(concealed ? switches : mask,i);
    sw.classList.toggle('on-path', !!path?.includes(i + 1));
    sw.disabled = !designing && bit(locked,i);
    sw.classList.toggle('locked',bit(locked,i));
    sw.setAttribute('aria-pressed', closed);
    sw.setAttribute('aria-label', [t('switch'), i+1, t(closed ? 'closed' : 'open'), bit(locked,i) ? t('fixed') : ''].join(' '));
  });
  $('#bulbState').textContent = t('live') + ' · ' + names(light);
  $('#retry').textContent = t(findingFault ? 'againFault' : 'retry');
  $('#test').hidden = page !== 2 || findingFault || level < 3 || (level === 3 && (trial.passed || !trial.moves));
  $('#test').textContent = t(level === 3 ? 'impossible' : 'test');
  $('#edit').hidden = page === 2;
  $('#advance').hidden = page === 4 || !trial.passed;
  $('#advance').textContent = level === faultLevel ? t('chapters')[3] + ' →' : t('advance');
  $('#hint').hidden = state.passed;
  $('#report').classList.toggle('success', state.passed && !state.hint);
  if (page === 2) {
    $('#report').textContent = taskMessage();
    return;
  }
  const solution = circuit.solve(mask, draft.locks, draft.goal);
  if (designing) {
    all('#targets button').forEach((el,i) => el.setAttribute('aria-pressed',bit(draft.goal,i)));
    all('#locks button').forEach((el,i) => el.setAttribute('aria-pressed',bit(draft.locks,i)));
    $('#preview').disabled = $('#share').disabled = !solution?.moves;
    $('#code').value = solution?.moves ? circuit.encode(draft) : '';
    $('#message').textContent = '';
    $('#report').textContent = !solution ? t('blocked') : solution.moves ? t('valid',{n:solution.moves}) : t('already');
  } else {
    $('#report').textContent = state.passed ? t(state.moves === 1 ? 'one' : 'done', {n:state.moves})
      : state.hint ? t('closer',{n:1 + Math.log2(solution.changes & -solution.changes)}) : '';
  }
}

function goTask(n) {
  selectedLamp = null;
  level = n;
  if (level === faultLevel) newFault();
  trial = newTrial(tasks[n].start);
  renderNetwork();
  $('#goal').focus({preventScroll:true});
  if ($('#goal').getBoundingClientRect().top < 0) $('#goal').scrollIntoView();
}
$('#goal').tabIndex = -1;
$('#prevTask').onclick = () => goTask(level - 1);
$('#nextTask').onclick = () => goTask(level + 1);
$('#advance').onclick = () => level === faultLevel ? goPage(3) : goTask(level + 1);
$('#hint').onclick = () => { current().hint = !current().hint; renderNetwork(); };
$('#retry').onclick = () => {
  selectedLamp = null;
  if (page === 2 && level === faultLevel) newFault();
  if (page === 2) trial = newTrial(tasks[level].start);
  else custom = newTrial(draft.start);
  renderNetwork();
};
$('#test').onclick = () => {
  trial.tested = true;
  trial.hint = false;
  trial.passed = level === 3 || (circuit.count(trial.mask) <= 4 && !circuit.weakLink(trial.mask));
  renderNetwork();
  if ($('#test').hidden) $('#advance').focus();
};
function setEditor(active) {
  selectedLamp = null;
  editing = active;
  custom = newTrial(draft.start);
  renderNetwork();
  const target = active ? $('#targets button') : $('#goal');
  target.focus({preventScroll:true});
  window.scrollTo(0,0);
}
$('#preview').onclick = () => setEditor(false);
$('#edit').onclick = () => setEditor(true);
$('#share').onclick = async () => {
  $('#code').value = circuit.encode(draft);
  try {
    await navigator.clipboard.writeText($('#code').value);
    $('#message').textContent = t('copied');
  } catch {
    $('#code').focus();
    $('#code').select();
    $('#message').textContent = t('manual');
  }
};
$('#load').onclick = () => {
  const decoded = circuit.decode($('#code').value.trim());
  if (!decoded) { $('#message').textContent = t('bad'); return; }
  draft = decoded;
  setEditor(false);
};
$('#code').onfocus = () => $('#code').select();
$('#code').onkeydown = event => { if (event.key === 'Enter') $('#load').click(); };

function showContents(open) {
  $('#contents').hidden = !open;
  $('.page').setAttribute('aria-expanded', open);
}
$('.page').onclick = () => showContents($('#contents').hidden);
document.addEventListener('click', event => {
  if (!event.target.closest('.controls')) showContents(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('#contents').hidden) {
    showContents(false);
    $('.page').focus();
  }
});
function render() {
  document.documentElement.lang = languages[lang];
  document.title = t('title') + ' · ' + (page === 0 ? 'Hack Club Explorables' : t('chapters')[page]);
  document.body.dataset.page = page;
  $('#lang').value = languages[lang];
  all('[data-t]').forEach(el => el.textContent = t(el.dataset.t));
  $('.page').setAttribute('aria-label', t('pages') + ', ' + (page + 1) + ' / ' + t('chapters').length);
  $('#num').textContent = '0' + (page + 1);
  $('#contents').replaceChildren();
  t('chapters').forEach((label, n) => {
    const button = document.createElement('button');
    button.textContent = '0' + (n + 1) + '   ' + label;
    if (n === page) button.setAttribute('aria-current','page');
    button.onclick = () => goPage(n);
    $('#contents').append(button);
  });
  ['#line1','#line2','#underline'].forEach((id,i) => $(id).textContent = t('headings')[page][i]);
  experiment.hidden = page >= 2;
  experiment.setAttribute('aria-label',t('chapters')[page]);
  experiment.setAttribute('aria-describedby',page === 0 ? 'description' : 'predict');
  $('#description').hidden = page !== 0;
  $('#network').hidden = page !== 2 && page !== 4;
  $('#measure').hidden = page !== 1;
  all('.reading').forEach(el => el.hidden = page !== 1);
  $('.results').hidden = page !== 0;
  buttons.forEach(el => el.hidden = true);
  $('#notes').hidden = true;
  $('#prevPage').hidden = page === 0;
  $('#prevPage').textContent = '← ' + t('back');
  $('#nextPage').textContent = page === 4 ? t('start') + ' ↺' : t('chapters')[page + 1] + ' →';
  if (page === 0) renderWire();
  if (page === 1) renderMeters();
  if (page === 2 || page === 4) renderNetwork();
  $('#single').hidden = page !== 3;
  if (page === 3) renderContact();
}

function goPage(n) {
  if (pending || n < 0 || n >= t('chapters').length) return;
  showContents(false);
  page = n;
  selectedLamp = null;
  render();
  $('h1').focus({preventScroll:true});
  window.scrollTo(0, 0);
}
$('#prevPage').onclick = () => goPage(page - 1);
$('#nextPage').onclick = () => goPage((page + 1) % t('chapters').length);
$('#lang').onchange = () => {
  lang = languages.indexOf($('#lang').value);
  try { localStorage.setItem('wire.language',languages[lang]); } catch {}
  showContents(false);
  if (pending) { clearTimeout(pending); pending = null; }
  const typed = $('#code').value;
  render();
  if (page === 4 && editing) $('#code').value = typed;
};
buildBoard();
render();
