/* ======================================================================
   script.js  -  CONTENTS (search for a heading to jump to it)
    1. Helpers
    2. Saving
    3. Settings: appearance
    4. Settings: AI service
    5. Backup
    6. Credits popup
    7. Settings: font and size
    8. Subject menu
    9. Built-in topics
   10. Built-in videos
   11. Uploaded files
   12. Your video links
   13. Your own subjects
   14. Progress chart
   15. To-do list
   16. Study calendar
   17. Send to folder
   18. AI chat
   19. Character and sounds
   20. Timer
   21. Music player
   22. Help tour
   ====================================================================== */


/* ======================================================================
   1. HELPERS
   Short names for finding and creating page elements.
   ====================================================================== */
/* Helpers */
const $ = id => document.getElementById(id);
const el = (tag, props) => Object.assign(document.createElement(tag), props);



/* ======================================================================
   2. SAVING
   Loads "data", then saves it to the browser and the server.
   ====================================================================== */
/* Saved data */
let data = { tasks: [], days: {} };

/* The server keeps its own copy (my-data/), so it still works if the browser forgets everything */
let browserCopy = null;
try {
  browserCopy = JSON.parse(localStorage.getItem('study'));
} catch (e) {}

/* Use whichever copy was changed last, so edits made while the server was off are not lost */
const browserIsNewer = !!browserCopy && (!window.__SAVED || (browserCopy.savedAt || 0) > (window.__SAVED.savedAt || 0));
try {
  data = Object.assign(data, browserIsNewer ? browserCopy : window.__SAVED);
} catch (e) {}

let serverTimer;
let wiping = false; /* true while everything is being cleared, so nothing gets saved again */

function sendToServer() {
  clearTimeout(serverTimer);
  if (wiping) return Promise.resolve();
  return fetch('/data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }).catch(() => {});
}

const save = () => {
  if (wiping) return;
  data.savedAt = Date.now();
  try {
    localStorage.setItem('study', JSON.stringify(data));
  } catch (e) {}
  clearTimeout(serverTimer);
  serverTimer = setTimeout(sendToServer, 300);
};

/* Give the server the browser's copy when the browser's is newer */
if (browserIsNewer) sendToServer();

/* Ask the browser not to clear this site's storage when space runs low */
try { navigator.storage?.persist?.(); } catch (e) {}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && serverTimer) sendToServer();
});



/* ======================================================================
   3. SETTINGS: APPEARANCE
   Dark mode, themes and background blur.
   ====================================================================== */
/* Config panel and dark mode */
const root = document.documentElement;
root.dataset.theme = data.theme || 'light';
$('dark').checked = data.theme === 'dark';

/* High contrast: style.css lets it override every theme */
root.dataset.contrast = data.contrast === true ? 'high' : 'normal';
$('contrast').checked = data.contrast === true;

$('contrast').onchange = e => {
  data.contrast = e.target.checked;
  root.dataset.contrast = data.contrast ? 'high' : 'normal';
  save();
};

$('config').onclick = () => {
  const panel = $('panel');
  panel.hidden = !panel.hidden;
  $('config').setAttribute('aria-expanded', !panel.hidden);
};

$('dark').onchange = e => {
  data.theme = root.dataset.theme = e.target.checked ? 'dark' : 'light';
  save();
};

/* Themes: "default" is the plain look; theme1, theme2 and theme3 add colours and a moving picture behind the page.
   The colours live in style.css; the pictures are backgrounds/theme1.gif, theme2.gif and theme3.gif */
const SKINS = ['default', 'theme1', 'theme2', 'theme3'];
const BLUR_MAX_PX = 40; /* what a slider value of 100 means */

if (!SKINS.includes(data.skin)) data.skin = 'default';
data.blur = Math.min(Math.max(Math.round(Number(data.blur)) || 0, 0), 100);

function applySkin() {
  root.dataset.skin = data.skin;
  root.style.setProperty('--blur', (data.blur * BLUR_MAX_PX / 100) + 'px');
  $('blur').disabled = data.skin === 'default';
  $('blur-out').textContent = data.blur;
}

$('skin').value = data.skin;
$('blur').value = data.blur;
applySkin();

$('skin').onchange = e => {
  data.skin = e.target.value;
  applySkin();
  save();
};

$('blur').oninput = e => {
  data.blur = Number(e.target.value);
  applySkin();
  save();
};



/* ======================================================================
   4. SETTINGS: AI SERVICE
   Choose Gemini or Groq and manage the key and model.
   ====================================================================== */
/* AI service: Gemini or Groq. The key is kept by server.js, never in the browser */
let aiSettings = null;
const aiSay = message => ($('ai-status').textContent = message);

function showAiSettings() {
  const info = aiSettings.providers[aiSettings.provider];
  $('ai-provider').value = aiSettings.provider;
  $('ai-model').value = info.model;
  $('ai-model').placeholder = info.defaultModel;
  $('ai-key').value = '';
  $('ai-key').placeholder = info.hasKey
    ? 'Saved. Paste to replace'
    : 'Paste your ' + info.name + ' key here';
  $('ai-clear').disabled = !info.hasSavedKey;
}

async function updateAi(change, done) {
  try {
    const response = await fetch('/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(change)
    });
    const result = await response.json();
    if (!response.ok) return aiSay(result.error || "Couldn't save that.");
    aiSettings = result;
    showAiSettings();
    aiSay(done);
  } catch (error) {
    aiSay('Could not reach the server. Open the page with start.bat.');
  }
}

fetch('/settings')
  .then(response => response.json())
  .then(result => {
    aiSettings = result;
    showAiSettings();
  })
  .catch(() => aiSay('Open the page with start.bat to change these.'));

$('ai-provider').onchange = () => {
  const id = $('ai-provider').value;
  updateAi({ provider: id }, 'Now using ' + aiSettings.providers[id].name + '.');
};

$('ai-save').onclick = () => {
  const change = { provider: $('ai-provider').value, model: $('ai-model').value };
  if ($('ai-key').value.trim()) change.key = $('ai-key').value;
  updateAi(change, 'Saved.');
};

$('ai-key').onkeydown = e => {
  if (e.key === 'Enter' && !e.isComposing) $('ai-save').click();
};

$('ai-clear').onclick = () => {
  const id = $('ai-provider').value;
  if (confirm('Remove the saved ' + aiSettings.providers[id].name + ' key?')) {
    updateAi({ provider: id, clearKey: true }, 'Key removed.');
  }
};



/* ======================================================================
   5. BACKUP
   Export and import your data as a JSON file.
   ====================================================================== */
/* Backup: tasks, ticks, calendar notes, video links and settings.
   Uploaded PDF/TXT files are stored separately and are not included. */
$('export').onclick = () => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = el('a', { href: url, download: 'study-backup-' + new Date().toISOString().slice(0, 10) + '.json' });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $('backup-status').textContent = 'Backup downloaded.';
};

$('import').onclick = () => $('import-input').click();

/* Clear all data: the server's copy, uploaded files, API keys and this browser's copy */
$('clear-all').onclick = async () => {
  if (!confirm('Delete ALL your data? Tasks, progress, notes, your own subjects, links, uploaded files, settings and saved API keys will be erased.')) return;
  if (!confirm('This cannot be undone. Export a backup first if you might want it. Delete everything now?')) return;

  wiping = true;
  clearTimeout(serverTimer);
  try {
    const response = await fetch('/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!response.ok) throw new Error('reset failed');
  } catch (error) {
    wiping = false;
    $('backup-status').textContent = 'Nothing was cleared. Check that start.bat is running, then try again.';
    return;
  }
  try { localStorage.removeItem('study'); } catch (error) {}
  try { await fileStore('readwrite', store => store.clear()); } catch (error) {}
  location.reload();
};

$('import-input').onchange = async () => {
  const file = $('import-input').files[0];
  const say = message => ($('backup-status').textContent = message);
  $('import-input').value = '';
  if (!file) return;

  let backup;
  try {
    backup = JSON.parse(await file.text());
  } catch (error) {
    return say("That file isn't a valid backup.");
  }

  const valid = backup && typeof backup === 'object' && !Array.isArray(backup) &&
    (backup.tasks === undefined || Array.isArray(backup.tasks)) &&
    (backup.links === undefined || Array.isArray(backup.links)) &&
    (backup.subjects === undefined || Array.isArray(backup.subjects)) &&
    ['days', 'ticks', 'hours'].every(key => backup[key] === undefined ||
      (backup[key] && typeof backup[key] === 'object' && !Array.isArray(backup[key])));
  if (!valid) return say("That file isn't a valid backup.");

  if (!confirm('Replace your current tasks, progress, notes and settings with this backup?')) return;

  try {
    localStorage.setItem('study', JSON.stringify(backup));
  } catch (error) {
    return say("Couldn't save the backup in this browser.");
  }

  backup.savedAt = Date.now();
  try { localStorage.setItem('study', JSON.stringify(backup)); } catch (error) {}
  wiping = true; /* stop the old data being saved over the backup during the reload */

  /* The server's copy is the one the page loads first, so replace that too */
  try {
    await fetch('/data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(backup)
    });
  } catch (error) {}
  location.reload();
};



/* ======================================================================
   6. CREDITS POPUP
   Shows credits.txt.
   ====================================================================== */
/* Credits: a big popup that shows credits.txt */
const creditsBox = $('credits');

async function openCredits() {
  creditsBox.hidden = false;
  $('credits-text').textContent = 'Loading...';
  $('credits-close').focus();

  try {
    const response = await fetch('credits.txt', { cache: 'no-store' });
    if (!response.ok) throw new Error('missing');
    const text = (await response.text()).trim();
    $('credits-text').textContent = text || '(credits.txt is empty.)';
  } catch (error) {
    $('credits-text').textContent = 'Could not load credits.txt. Make sure it is next to server.js and the server is running.';
  }
}

function closeCredits() {
  creditsBox.hidden = true;
  $('credits-open').focus();
}

$('credits-open').onclick = openCredits;
$('credits-close').onclick = closeCredits;
creditsBox.onclick = e => {
  if (e.target === creditsBox) closeCredits();
};

document.addEventListener('keydown', e => {
  if (creditsBox.hidden) return;
  if (e.key === 'Escape') closeCredits();
  /* Keep Tab inside the popup: its only control is the close button */
  if (e.key === 'Tab') {
    e.preventDefault();
    $('credits-close').focus();
  }
});



/* ======================================================================
   7. SETTINGS: FONT AND SIZE
   Applies and remembers your text preferences.
   ====================================================================== */
/* Font choice */
const FONTS = {
  default: '"Bricolage Grotesque", system-ui, sans-serif',
  helvetica: '"Helvetica Neue", Inter, Arial, sans-serif',
  arial: 'Arial, Helvetica, sans-serif',
  times: '"Times New Roman", Times, serif',
  comic: '"Comic Sans MS", "Comic Sans", cursive',
  roboto: 'Roboto, system-ui, sans-serif',
  determination: 'Determination, "Pixelify Sans", monospace'
};

const applyFont = name => root.style.setProperty('--font', FONTS[name]);

if (!FONTS[data.font]) data.font = 'default';
$('font').value = data.font;
applyFont(data.font);

$('font').onchange = e => {
  data.font = e.target.value;
  applyFont(data.font);
  save();
};


/* Text size (percent of the normal size) */
const applySize = percent => {
  root.style.fontSize = percent + '%';
  $('size-out').textContent = percent + '%';
};

data.size = Math.min(Math.max(Number(data.size) || 100, 75), 150);
$('size').value = data.size;
applySize(data.size);

$('size').oninput = e => {
  data.size = Number(e.target.value);
  applySize(data.size);
  save();
};



/* ======================================================================
   8. SUBJECT MENU
   Cards, shortcut icons, tabs and dropdown animation.
   ====================================================================== */
/* Subjects and side menu */
const side = $('side');
const subjectButtons = document.querySelectorAll('.subject');

/* Opens one subject's side menu, or closes it when name is null */
function showSubject(name) {
  side.classList.toggle('open', name !== null);

  document.querySelectorAll('.subject').forEach(button => {
    const active = button.dataset.panel === name;
    button.setAttribute('aria-expanded', active);
  });

  if (name === null) return;

  document.querySelectorAll('.subject-panel').forEach(panel => {
    panel.hidden = panel.id !== 'panel-' + name;
  });
}

/* Shortcut icons on each subject */
const SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" ' +
  'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';

const ICONS = {
  topics: SVG + '<rect x="4" y="3" width="16" height="18" rx="2"/>' +
    '<path d="M7 8l1.5 1.5L11 7M13 9h4M7 14h2M13 14h4M7 17.5h2M13 17.5h4"/></svg>',
  materials: SVG + '<path d="M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zM12 6v14"/></svg>',
  videos: SVG + '<path d="M3 6l9 6-9 6zM16 6v12M21 6v12"/></svg>'
};

/* Gives a subject button its click handler and wraps it in a card with the shortcuts */
function setupSubjectButton(button) {
  const name = button.dataset.panel;
  const card = el('div', { className: 'subject-card' });

  button.onclick = () => {
    const isOpen = button.getAttribute('aria-expanded') === 'true';
    showSubject(isOpen ? null : name);
  };

  const row = el('div', { className: 'shortcuts' });

  Object.entries(ICONS).forEach(([tab, icon]) => {
    const shortcut = el('button', {
      innerHTML: icon,
      title: tab[0].toUpperCase() + tab.slice(1),
      ariaLabel: button.textContent + ' ' + tab
    });

    shortcut.onclick = () => {
      showSubject(name);
      $('panel-' + name).querySelector('[data-tab="' + tab + '"]').click();
    };

    row.append(shortcut);
  });

  button.replaceWith(card);
  card.append(button, row);
}

subjectButtons.forEach(setupSubjectButton);

$('close').onclick = () => showSubject(null);

/* Menu tabs */
function wireTabs(panel) {
  const buttons = panel.querySelectorAll('[data-tab]');

  buttons.forEach(button => {
    button.onclick = () => {
      buttons.forEach(other => {
        other.setAttribute('aria-pressed', other === button);
      });
      panel.querySelectorAll('[data-content]').forEach(content => {
        content.hidden = content.dataset.content !== button.dataset.tab;
      });
    };
  });
}

document.querySelectorAll('.subject-panel').forEach(wireTabs);


/* Dropdown animation */
function animateTopic(group, summary, list) {
  let animation;
  let closing = false;

  summary.onclick = e => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    e.preventDefault();

    const start = group.offsetHeight;
    const opening = !group.open || closing;
    if (animation) animation.cancel();

    group.open = true;
    closing = !opening;
    group.classList.toggle('closing', closing);

    const border = group.offsetHeight - group.clientHeight;
    const end = opening ? group.offsetHeight : summary.offsetHeight + border;
    const timing = { duration: 350, easing: 'ease-in-out', fill: 'forwards' };

    animation = group.animate({ height: [start + 'px', end + 'px'] }, timing);
    list.animate({ opacity: opening ? [0, 1] : [1, 0] }, { duration: 350 });

    animation.onfinish = () => {
      group.open = opening;
      closing = false;
      group.classList.remove('closing');
      animation.cancel();
    };
  };
}



/* ======================================================================
   9. BUILT-IN TOPICS
   Syllabus data and its tick boxes.
   ====================================================================== */
/* Topic checklists */
const TOPICS = {
  english: [
    ["Section A: Reading", [
      "Two previously unseen text extracts",
      "Short- and long-answer questions (40 marks)",
      "Linguistic and structural devices",
      "Links between writers’ ideas and perspectives"
    ]],
    ["Section B: Transactional writing", [
      "Directed writing based on the source texts (30 marks)",
      "Article for a magazine or newspaper",
      "Speech / talk",
      "Letter",
      "Contribution to a website"
    ]],
    ["Section C: Imaginative and discursive writing", [
      "One task from a choice of three (30 marks)",
      "Discursive",
      "Narrative",
      "Descriptive"
    ]],
    ["Text types studied", [
      "Fiction",
      "Journalism (articles, reviews)",
      "Speeches, journals, reference extracts",
      "Literary non-fiction: autobiography, letters, obituaries, travel writing"
    ]],
    ["Spoken Language endorsement (optional)", [
      "Prepared speech or formal debate (max 10 min)",
      "Questions from the audience",
      "Graded Not Classified / Pass / Merit / Distinction"
    ]]
  ],
  bangla: [
    ["Theme 1: Home and abroad", [
      "Life in the town and rural life",
      "Holidays, tourist information and directions",
      "Services (e.g. bank, post office)",
      "Customs",
      "Everyday life, traditions and communities"
    ]],
    ["Theme 2: Education and employment", [
      "School life and routine",
      "School rules and pressures",
      "School trips, events and exchanges",
      "Work, careers and volunteering",
      "Future plans"
    ]],
    ["Theme 3: Personal life and relationships", [
      "House and home",
      "Daily routines and helping at home",
      "Role models",
      "Relationships with family and friends",
      "Childhood"
    ]],
    ["Theme 4: The world around us", [
      "Environmental issues",
      "Weather and climate",
      "Travel and transport",
      "The media",
      "Information and communication technology"
    ]],
    ["Theme 5: Social activities, fitness and health", [
      "Special occasions",
      "Hobbies, interests, sports and exercise",
      "Shopping and money matters",
      "Accidents, injuries, common ailments and health issues",
      "Food and drink"
    ]]
  ],
  maths: [
    ["Number", [
      "Four operations and brackets",
      "Primes, factors, multiples (HCF, LCM)",
      "Indices, powers and roots",
      "Surds and rationalising",
      "Types of number",
      "Weights, measures and money",
      "Fractions, decimals, ratio, proportion, percentage",
      "Accuracy and bounds",
      "Standard form"
    ]],
    ["Sets", [
      "Set language and notation",
      "Union, intersection, complement, subsets",
      "Universal and null set",
      "Venn diagrams"
    ]],
    ["Algebra", [
      "Basic processes and formulae",
      "Factorisation and factor theorem",
      "Algebraic fractions",
      "Equations (1st–3rd degree)",
      "Simultaneous equations (incl. linear + quadratic)",
      "Linear and quadratic inequalities",
      "Sequences"
    ]],
    ["Functions", [
      "Function notation, domain and range",
      "Composite and inverse functions",
      "Variation and proportion",
      "Straight-line and curved graphs",
      "Gradients and differentiation",
      "Stationary points and rates of change",
      "Linear kinematics"
    ]],
    ["Matrices", [
      "Representing data",
      "Add, multiply, scalar multiply",
      "Identity and zero matrices",
      "Determinants and inverses (2×2)",
      "Matrix transformations"
    ]],
    ["Geometry", [
      "Angle properties and reasoning",
      "Quadrilaterals and symmetry",
      "Pythagoras in 2D and 3D",
      "Similarity and congruence",
      "Circle theorems and cyclic quadrilaterals",
      "Loci and constructions"
    ]],
    ["Mensuration", [
      "Length, area and volume",
      "2D and 3D shapes",
      "Arc length and sector area"
    ]],
    ["Vectors and transformation geometry", [
      "Vector notation and quantities",
      "Sum, difference, scalar multiples, modulus",
      "Vector geometry problems",
      "Reflection, rotation, translation, enlargement",
      "Combined transformations",
      "Matrix × vector"
    ]],
    ["Trigonometry", [
      "Sin, cos, tan",
      "Sine and cosine rules (2D and 3D)",
      "Angles of elevation and depression",
      "Bearings"
    ]],
    ["Statistics and probability", [
      "Graphical representation of data",
      "Mean, median, mode",
      "Grouped data",
      "Probability basics",
      "Addition and product rules",
      "Tree diagrams",
      "Conditional probability",
      "Expected frequency"
    ]]
  ],
  physics: [
    ["Forces and motion", [
      "Movement and position",
      "Forces, movement, shape and momentum"
    ]],
    ["Electricity", [
      "Mains electricity",
      "Energy and voltage in circuits",
      "Electric charge"
    ]],
    ["Waves", [
      "Properties of waves",
      "The electromagnetic spectrum",
      "Light and sound"
    ]],
    ["Energy resources and energy transfers", [
      "Energy transfers",
      "Work and power",
      "Energy resources and electricity generation"
    ]],
    ["Solids, liquids and gases", [
      "Density and pressure",
      "Change of state",
      "Ideal gas molecules"
    ]],
    ["Magnetism and electromagnetism", [
      "Magnetism",
      "Electromagnetism",
      "Electromagnetic induction"
    ]],
    ["Radioactivity and particles", [
      "Radioactivity",
      "Fission and fusion"
    ]],
    ["Astrophysics", [
      "Motion in the universe",
      "Stellar evolution",
      "Cosmology"
    ]]
  ],
  chemistry: [
    ["Principles of chemistry", [
      "States of matter",
      "Elements, compounds and mixtures",
      "Atomic structure",
      "The Periodic Table",
      "Chemical formulae, equations and calculations",
      "Ionic bonding",
      "Covalent bonding",
      "Metallic bonding",
      "Electrolysis"
    ]],
    ["Inorganic chemistry", [
      "Group 1 (alkali metals)",
      "Group 7 (halogens)",
      "Gases in the atmosphere",
      "Reactivity series",
      "Extraction and uses of metals",
      "Acids, alkalis and titrations",
      "Acids, bases and salt preparations",
      "Chemical tests"
    ]],
    ["Physical chemistry", [
      "Energetics",
      "Rates of reaction",
      "Reversible reactions and equilibria"
    ]],
    ["Organic chemistry", [
      "Introduction",
      "Crude oil",
      "Alkanes",
      "Alkenes",
      "Alcohols",
      "Carboxylic acids",
      "Esters",
      "Synthetic polymers"
    ]]
  ],
  ict: [
    ["Digital Devices", [
      "Types of digital devices",
      "Features of digital devices",
      "Software",
      "Peripheral devices: input and output",
      "Peripheral devices: storage",
      "Memory",
      "Processors",
      "ICT systems to meet specified needs"
    ]],
    ["Connectivity", [
      "Types of digital communications",
      "Factors influencing choice of communication",
      "Requirements for connecting to a network",
      "Benefits of a LAN/home network",
      "Securing data on a network"
    ]],
    ["Operating Online", [
      "Risks to data and personal information",
      "Impact of the internet on individuals",
      "Online working from home",
      "Impact on organisations",
      "Impact on society",
      "Types of online communities",
      "Use of online communities",
      "Implications of digital technologies",
      "Availability and use of online information"
    ]],
    ["Online Goods and Services", [
      "Types of services",
      "Impact of online services",
      "Online software"
    ]],
    ["Applying ICT", [
      "Software applications",
      "Data and information",
      "Using software applications",
      "Reviewing outcomes"
    ]],
    ["Software Skills", [
      "Word processing",
      "Database management",
      "Spreadsheet",
      "Web authoring",
      "Presentation",
      "Graphics",
      "File management"
    ]]
  ],
  fpm: [
    ["Logarithmic functions and indices", [
      "Exponential and logarithmic functions",
      "Indices and their properties",
      "Manipulation of surds",
      "Rationalising the denominator"
    ]],
    ["The quadratic function", [
      "Manipulating quadratic expressions",
      "Roots of a quadratic equation",
      "Functions of quadratics (max/min, range)"
    ]],
    ["Identities and inequalities", [
      "Algebraic division",
      "Factor and remainder theorems",
      "Solving equations, including cubics",
      "Linear and quadratic inequalities",
      "Graphical linear inequalities"
    ]],
    ["Graphs", [
      "Graphs of polynomials and rational functions",
      "Solving equations and inequalities graphically"
    ]],
    ["Series", [
      "Sigma (Σ) notation",
      "Arithmetic and geometric series"
    ]],
    ["The binomial series", [
      "Binomial series for (1 + x)ⁿ"
    ]],
    ["Scalar and vector quantities", [
      "Addition and subtraction of coplanar vectors",
      "Components and resolved parts",
      "Magnitude and position vectors",
      "Unit vectors",
      "Using vectors to prove simple properties"
    ]],
    ["Rectangular Cartesian coordinates", [
      "Distance between two points",
      "Point dividing a line in a ratio",
      "Gradient of a line",
      "Equation of a straight line",
      "Parallel and perpendicular lines"
    ]],
    ["Calculus", [
      "Differentiation and integration of powers and sums",
      "Product, quotient and function-of-a-function rules",
      "Kinematics, areas and volumes",
      "Stationary points, maxima and minima",
      "Tangents and normals",
      "Rates of change"
    ]],
    ["Trigonometry", [
      "Radian measure, arc length and sector area",
      "Basic ratios and exact values",
      "2D and 3D applications",
      "Sine and cosine formulae",
      "Trigonometric identities",
      "Addition formulae",
      "Solving trigonometric equations"
    ]]
  ],
};

data.ticks = data.ticks || {};

Object.entries(TOPICS).forEach(([subject, topics]) => {
  const container = $('panel-' + subject).querySelector('[data-content="topics"]');

  topics.forEach(([title, items]) => {
    const group = el('details', { className: 'topic' });
    const summary = el('summary', {});
    const list = el('ul', {});
    const keys = items.map(item => subject + '|' + title + '|' + item);

    const showCount = () => {
      const done = keys.filter(key => data.ticks[key]).length;
      summary.textContent = title + ' (' + done + '/' + items.length + ')';
    };

    items.forEach((item, i) => {
      const check = el('input', { type: 'checkbox', checked: !!data.ticks[keys[i]] });
      const label = el('label', {});
      const row = el('li', {});

      check.onchange = () => {
        data.ticks[keys[i]] = check.checked;
        save();
        showCount();
        drawProgress();
      };

      label.append(check, el('span', { textContent: item }));
      row.append(label);
      list.append(row);
    });

    showCount();
    group.append(summary, list);
    animateTopic(group, summary, list);
    container.append(group);
  });
});



/* ======================================================================
   10. BUILT-IN VIDEOS
   One YouTube playlist or video per subject.
   ====================================================================== */
/* Videos: one YouTube playlist (or single video) per subject */
const VIDEOS = {
  english:   { playlist: 'PLQOQoSZJZCg-1Fd5a_dID2twYKuVJr0Ns' },
  bangla:    { video: 'j8lJeZY_XZ8' },
  maths:     { playlist: 'PL6kElGuedc1Hy0rZrQZ691L-qRy9fpMdQ' },
  physics:   { playlist: 'PLxVzWRo0juqm11iWhnKBpCDOcH54g54lB' },
  chemistry: { playlist: 'PLyI1UaMHsBtlA9-RE43Rx7SzIzG5j173U' },
  ict:       { playlist: 'PLPlPY4icAjBscQgp29cpqGGALS6eAFuHF' },
  fpm:       { playlist: 'PLWVNtfFrK6xw' }
};

Object.entries(VIDEOS).forEach(([subject, source]) => {
  const panel = $('panel-' + subject);
  const container = panel.querySelector('[data-content="videos"]');
  const name = panel.querySelector('h2').textContent;
  const id = source.playlist || source.video;

  if (!id) {
    container.append(el('p', { textContent: 'No videos added yet.' }));
    return;
  }

  const embed = source.playlist
    ? 'https://www.youtube.com/embed/videoseries?list=' + id
    : 'https://www.youtube.com/embed/' + id;
  const page = source.playlist
    ? 'https://www.youtube.com/playlist?list=' + id
    : 'https://www.youtube.com/watch?v=' + id;

  container.append(
    el('a', { href: page, target: '_blank', rel: 'noopener', textContent: 'Open ' + name + ' videos on YouTube' }),
    el('iframe', {
      loading: 'lazy',
      className: 'video',
      title: name + ' videos',
      src: embed,
      allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share',
      allowFullscreen: true,
      referrerPolicy: 'strict-origin-when-cross-origin'
    })
  );
});



/* ======================================================================
   11. UPLOADED FILES
   PDF and TXT files, kept in the browser and on the server.
   ====================================================================== */
/* Uploads: PDF and text files you add yourself (kept in this browser) */
const MAX_UPLOAD = 50 * 1024 * 1024;
const uploads = [];
const upPanels = {};
const uploadPop = $('upload-pop');

/* IndexedDB can hold whole files, unlike localStorage */
let dbPromise;

function fileStore(mode, run) {
  dbPromise = dbPromise || new Promise((resolve, reject) => {
    const request = indexedDB.open('study-files', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  return dbPromise.then(db => new Promise((resolve, reject) => {
    const tx = db.transaction('files', mode);
    const request = run(tx.objectStore('files'));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  }));
}

/* Copies of uploaded files are kept on the server too (my-data/files) */
function pushFile(file) {
  const meta = { subject: file.subject, kind: file.kind, title: file.title, added: file.added };
  return fetch('/files/' + file.id, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/octet-stream', 'X-File-Meta': encodeURIComponent(JSON.stringify(meta)) },
    body: file.blob
  }).catch(() => {});
}

/* Deleted IDs are remembered, so a file deleted while the server was off does not come back */
const deletedFiles = () => (Array.isArray(data.deletedFiles) ? data.deletedFiles : []);
const dropFile = id => {
  data.deletedFiles = [...deletedFiles(), id];
  save();
  return fetch('/files/' + id, { method: 'DELETE' }).catch(() => {});
};

/* Add an "uploads" list and a reader to every Materials tab */
function setupMaterials(panel) {
  const subject = panel.id.replace('panel-', '');
  const container = panel.querySelector('[data-content="materials"]');

  const papers = el('div', { className: 'papers' });
  papers.append(...container.children);

  const list = el('ul', { className: 'my-files' });
  const box = el('div', { className: 'uploads', hidden: true });
  box.append(el('h3', { className: 'uploads-title', textContent: 'My uploads' }), list);

  const viewerTitle = el('strong');
  const close = el('button', { textContent: 'Close' });
  const bar = el('div', { className: 'viewer-bar' });
  const view = el('div');
  const viewer = el('div', { className: 'viewer', hidden: true });
  bar.append(viewerTitle, close);
  viewer.append(bar, view);

  close.onclick = () => closeViewer(subject);
  container.append(box, viewer, papers);
  upPanels[subject] = { box, list, viewer, viewerTitle, view, papers, url: '', openId: '' };

  const label = panel.querySelector('h2').textContent;
  $('up-subject').append(el('option', { value: subject, textContent: label }));
  $('link-subject').append(el('option', { value: subject, textContent: label }));
}

document.querySelectorAll('.subject-panel').forEach(setupMaterials);

function closeViewer(subject) {
  const ui = upPanels[subject];
  if (ui.url) URL.revokeObjectURL(ui.url);
  ui.url = '';
  ui.openId = '';
  ui.view.replaceChildren();
  ui.viewer.hidden = true;
  ui.papers.hidden = false;
}

/* Saved AI answers read "Question: ... Answer: ...". They are shown formatted, with the maths drawn. */
const SAVED_ANSWER = /^Question:\n([\s\S]*?)\n\nAnswer:\n([\s\S]*)$/;

function showAnswer(note, question, answer) {
  const box = el('div', { className: 'note message model saved-answer' });
  const body = el('div');

  box.append(
    el('p', { className: 'saved-label', textContent: 'Question' }),
    el('p', { className: 'saved-question', textContent: question }),
    el('hr'),
    el('p', { className: 'saved-label', textContent: 'Answer' }),
    body
  );
  note.replaceWith(box);
  window.renderMarkdown(body, answer.trim());
}

function openFile(subject, file) {
  const ui = upPanels[subject];
  closeViewer(subject);
  ui.openId = file.id;
  ui.viewerTitle.textContent = file.title;

  if (file.kind === 'pdf') {
    ui.url = URL.createObjectURL(file.blob);
    ui.view.append(el('iframe', { className: 'paper', title: file.title, src: ui.url }));
  } else {
    const note = el('pre', { className: 'note', textContent: 'Loading...' });
    ui.view.append(note);
    file.blob.text()
      .then(text => {
        const saved = SAVED_ANSWER.exec(text);
        const isAnswer = file.kind === 'md' || file.title.startsWith('AI answer:');
        if (saved && isAnswer && window.renderMarkdown) return showAnswer(note, saved[1], saved[2]);
        note.textContent = text || '(This file is empty.)';
      })
      .catch(() => (note.textContent = 'Could not read this file.'));
  }

  ui.viewer.hidden = false;
  ui.papers.hidden = true;
}

async function removeFile(file) {
  if (!confirm('Delete "' + file.title + '"?')) return;
  try {
    await fileStore('readwrite', store => store.delete(file.id));
  } catch (error) {
    return;
  }
  dropFile(file.id);
  uploads.splice(uploads.indexOf(file), 1);
  if (upPanels[file.subject].openId === file.id) closeViewer(file.subject);
  drawUploads(file.subject);
}

function drawUploads(subject) {
  const ui = upPanels[subject];
  const mine = uploads.filter(file => file.subject === subject).sort((a, b) => a.added - b.added);

  ui.box.hidden = !mine.length;
  if (ui.hint) ui.hint.hidden = mine.length > 0;
  ui.list.replaceChildren(...mine.map(file => {
    const row = el('li');
    const open = el('button', { className: 'file-open', textContent: file.title });
    const kind = el('span', { className: 'file-kind', textContent: file.kind === 'md' ? 'AI' : file.kind.toUpperCase() });
    const remove = el('button', { textContent: '×', ariaLabel: 'Delete ' + file.title });

    open.onclick = () => openFile(subject, file);
    remove.onclick = () => removeFile(file);
    row.append(open, kind, remove);
    return row;
  }));
}

/* Load the files saved earlier */
/* Files only on the server come back into the browser; files only in the browser are backed up */
async function syncFiles() {
  try {
    const listed = await (await fetch('/files')).json();
    const have = new Set(uploads.map(file => file.id));
    const onServer = new Set(listed.map(file => file.id));

    for (const meta of listed) {
      if (deletedFiles().includes(meta.id)) {
        await fetch('/files/' + meta.id, { method: 'DELETE' });
        continue;
      }
      if (have.has(meta.id)) continue;
      const body = await (await fetch('/files/' + meta.id)).blob();
      const record = { ...meta, blob: meta.kind === 'pdf' ? new Blob([body], { type: 'application/pdf' }) : body };
      await fileStore('readwrite', store => store.put(record));
      uploads.push(record);
    }
    for (const file of uploads) {
      if (!onServer.has(file.id)) await pushFile(file);
    }
    Object.keys(upPanels).forEach(drawUploads);
  } catch (error) {}
}

fileStore('readonly', store => store.getAll())
  .then(saved => {
    uploads.push(...saved);
    Object.keys(upPanels).forEach(drawUploads);
  })
  .catch(() => {})
  .then(syncFiles);

/* The upload popup */
function closePopup() {
  uploadPop.hidden = true;
  $('upload-open').setAttribute('aria-expanded', 'false');
}

function resetUploadForm() {
  $('up-input').value = '';
  $('up-file').textContent = 'PDF, TXT';
  $('up-title').value = '';
  $('up-status').textContent = '';
}

$('upload-open').onclick = () => {
  if (!uploadPop.hidden) return closePopup();
  closeSubjectPop();

  /* Pre-select the subject whose menu is open */
  const shown = document.querySelector('.subject-panel:not([hidden])');
  if (shown && side.classList.contains('open')) {
    $('up-subject').value = $('link-subject').value = shown.id.replace('panel-', '');
  }

  uploadPop.hidden = false;
  $('upload-open').setAttribute('aria-expanded', 'true');
  $('up-choose').focus();
};

document.addEventListener('click', e => {
  if (uploadPop.hidden) return;
  if (uploadPop.contains(e.target) || $('upload-open').contains(e.target)) return;
  closePopup();
});

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || uploadPop.hidden) return;
  closePopup();
  $('upload-open').focus();
});

$('up-choose').onclick = () => $('up-input').click();

$('up-input').onchange = () => {
  const file = $('up-input').files[0];
  $('up-file').textContent = file ? file.name : 'PDF, TXT';
  $('up-status').textContent = '';
};

$('up-title').onkeydown = e => {
  if (e.key === 'Enter' && !e.isComposing) $('up-add').click();
};

$('up-add').onclick = async () => {
  /* Ask the browser not to evict saved files when storage runs low */
  try { navigator.storage?.persist?.(); } catch (error) {}

  const file = $('up-input').files[0];
  const subject = $('up-subject').value;
  const say = message => ($('up-status').textContent = message);

  if (!subject) return say('Add a subject first.');
  if (!file) return say('Choose a PDF or TXT file first.');

  const name = file.name.toLowerCase();
  const kind = name.endsWith('.pdf') ? 'pdf' : name.endsWith('.txt') ? 'txt' : '';
  if (!kind) return say('Only PDF and TXT files can be added.');
  if (file.size > MAX_UPLOAD) return say('That file is bigger than 50 MB.');

  const record = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    subject,
    kind,
    title: $('up-title').value.trim() || file.name.replace(/\.[^.]+$/, ''),
    blob: kind === 'pdf' ? new Blob([file], { type: 'application/pdf' }) : file,
    added: Date.now()
  };

  $('up-add').disabled = true;
  try {
    await fileStore('readwrite', store => store.put(record));
  } catch (error) {
    $('up-add').disabled = false;
    return say(error && error.name === 'QuotaExceededError'
      ? 'Not enough storage space in this browser.'
      : "Couldn't save the file in this browser.");
  }
  $('up-add').disabled = false;

  uploads.push(record);
  pushFile(record);
  drawUploads(subject);
  closePopup();
  resetUploadForm();

  /* Show it in that subject's Materials tab */
  showSubject(subject);
  $('panel-' + subject).querySelector('[data-tab="materials"]').click();
};



/* ======================================================================
   12. YOUR VIDEO LINKS
   Checks, saves and shows pasted YouTube links.
   ====================================================================== */
/* Video links: YouTube videos and playlists you add yourself */
data.links = Array.isArray(data.links) ? data.links : [];
const linkPanels = {};

/* Turns a pasted YouTube link into { video, list }, or null if it isn't one */
function parseYouTube(text) {
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text);
  } catch (error) {
    return null;
  }

  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const part = url.pathname.split('/');
  const list = url.searchParams.get('list') || '';
  let video = '';

  if (host === 'youtu.be') {
    video = part[1];
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (part[1] === 'watch') video = url.searchParams.get('v') || '';
    else if (['embed', 'shorts', 'live', 'v'].includes(part[1])) video = part[2] || '';
  } else {
    return null;
  }

  video = /^[\w-]{11}$/.test(video) && video !== 'videoseries' ? video : '';
  const playlist = /^[\w-]{10,64}$/.test(list) ? list : '';
  return video || playlist ? { video, list: playlist } : null;
}

const embedUrl = link => link.video
  ? 'https://www.youtube.com/embed/' + encodeURIComponent(link.video) +
    (link.list ? '?list=' + encodeURIComponent(link.list) : '')
  : 'https://www.youtube.com/embed/videoseries?list=' + encodeURIComponent(link.list);

const watchUrl = link => link.video
  ? 'https://www.youtube.com/watch?v=' + encodeURIComponent(link.video) +
    (link.list ? '&list=' + encodeURIComponent(link.list) : '')
  : 'https://www.youtube.com/playlist?list=' + encodeURIComponent(link.list);

function setupLinks(panel) {
  const subject = panel.id.replace('panel-', '');
  const list = el('div');
  const box = el('div', { className: 'uploads my-videos', hidden: true });

  box.append(el('h3', { className: 'uploads-title', textContent: 'My videos' }), list);
  panel.querySelector('[data-content="videos"]').append(box);
  linkPanels[subject] = { box, list };
}

document.querySelectorAll('.subject-panel').forEach(setupLinks);

function drawLinks(subject) {
  const ui = linkPanels[subject];
  const mine = data.links.filter(link => link.subject === subject);

  ui.box.hidden = !mine.length;
  if (ui.hint) ui.hint.hidden = mine.length > 0;
  ui.list.replaceChildren(...mine.map(link => {
    const kind = link.list ? 'Playlist' : 'Video';
    const item = el('div', { className: 'my-video' });
    const bar = el('div', { className: 'video-bar' });
    const remove = el('button', { textContent: 'Remove', ariaLabel: 'Remove this ' + kind.toLowerCase() });

    remove.onclick = () => {
      data.links.splice(data.links.indexOf(link), 1);
      save();
      drawLinks(subject);
    };

    bar.append(
      el('span', { textContent: kind }),
      el('a', { href: watchUrl(link), target: '_blank', rel: 'noopener', textContent: 'Open on YouTube' }),
      remove
    );
    item.append(
      el('iframe', {
        loading: 'lazy',
        className: 'video',
        title: 'Added ' + kind.toLowerCase(),
        src: embedUrl(link),
        allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share',
        allowFullscreen: true,
        referrerPolicy: 'strict-origin-when-cross-origin'
      }),
      bar
    );
    return item;
  }));
}

Object.keys(linkPanels).forEach(drawLinks);

$('link-url').onkeydown = e => {
  if (e.key === 'Enter' && !e.isComposing) $('link-add').click();
};

$('link-add').onclick = () => {
  const subject = $('link-subject').value;
  const text = $('link-url').value.trim();
  const say = message => ($('link-status').textContent = message);

  if (!subject) return say('Add a subject first.');
  if (!text) return say('Paste a YouTube link first.');

  const found = parseYouTube(text);
  if (!found) return say('Only YouTube video or playlist links work.');

  data.links.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
    subject,
    video: found.video,
    list: found.list,
    added: Date.now()
  });
  save();
  drawLinks(subject);

  closePopup();
  $('link-url').value = '';
  $('link-status').textContent = '';

  /* Show it in that subject's Videos tab */
  showSubject(subject);
  $('panel-' + subject).querySelector('[data-tab="videos"]').click();
  linkPanels[subject].list.lastElementChild.scrollIntoView({ block: 'nearest' });
};



/* ======================================================================
   13. YOUR OWN SUBJECTS
   Create, edit and delete subjects and their checklists.
   ====================================================================== */
/* Subjects you add yourself (saved in this browser, each with its own editable topics) */
const MAX_NAME = 40;
const subjectPop = $('subject-pop');
const openGroups = {};

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/* Makes sure saved subjects are well-formed, in case the data was edited or imported */
function cleanSubjects(list) {
  if (!Array.isArray(list)) return [];

  const isObject = value => value && typeof value === 'object';
  const text = (value, max) => String(value == null ? '' : value).slice(0, max);
  const seen = new Set();
  const clean = [];

  list.forEach(s => {
    if (!isObject(s) || !/^custom-[a-z0-9]{6,30}$/.test(s.id) || seen.has(s.id)) return;

    const name = text(s.name, MAX_NAME).trim();
    if (!name) return;

    seen.add(s.id);
    clean.push({
      id: s.id,
      name,
      topics: (Array.isArray(s.topics) ? s.topics : []).filter(isObject).map(t => ({
        id: typeof t.id === 'string' && t.id ? t.id.slice(0, 40) : uid(),
        title: text(t.title, 60),
        items: (Array.isArray(t.items) ? t.items : []).filter(isObject).map(i => ({
          text: text(i.text, 200),
          done: !!i.done
        }))
      }))
    });
  });

  return clean;
}

data.subjects = cleanSubjects(data.subjects);

/* The editable topics: dropdowns you can name, reorder and delete, each with a checklist */
function renderTopics(subj, focusId) {
  const container = $('panel-' + subj.id).querySelector('[data-content="topics"]');
  const open = openGroups[subj.id] = openGroups[subj.id] || new Set();
  container.replaceChildren();

  if (!subj.topics.length) {
    container.append(el('p', { textContent: 'No dropdowns yet. Name one below, then fill it with checklist items.' }));
  }

  subj.topics.forEach((topic, index) => {
    const group = el('details', { className: 'topic', open: open.has(topic.id) });
    const summary = el('summary');
    const body = el('div', { className: 'topic-body' });
    const list = el('ul');
    const label = () => topic.title.trim() || 'Untitled';

    const showCount = () => {
      const done = topic.items.filter(item => item.done).length;
      summary.textContent = label() + ' (' + done + '/' + topic.items.length + ')';
    };

    /* Name, order and delete */
    const tools = el('div', { className: 'topic-tools' });
    const title = el('input', { className: 'topic-title', value: topic.title, maxLength: 60, ariaLabel: 'Dropdown name' });
    const up = el('button', { type: 'button', textContent: '▲', title: 'Move up', ariaLabel: 'Move dropdown up', disabled: index === 0 });
    const down = el('button', {
      type: 'button', textContent: '▼', title: 'Move down', ariaLabel: 'Move dropdown down',
      disabled: index === subj.topics.length - 1
    });
    const del = el('button', { type: 'button', textContent: '×', title: 'Delete dropdown', ariaLabel: 'Delete dropdown' });

    const move = step => {
      subj.topics.splice(index + step, 0, subj.topics.splice(index, 1)[0]);
      save();
      renderTopics(subj);
    };

    title.oninput = () => {
      topic.title = title.value;
      save();
      showCount();
    };
    up.onclick = () => move(-1);
    down.onclick = () => move(1);
    del.onclick = () => {
      const count = topic.items.length;
      if (count && !confirm('Delete "' + label() + '" and its ' + count + (count === 1 ? ' item?' : ' items?'))) return;
      subj.topics.splice(index, 1);
      open.delete(topic.id);
      save();
      renderTopics(subj);
      drawProgress();
    };
    tools.append(title, up, down, del);

    /* The checklist */
    topic.items.forEach((item, i) => {
      const row = el('li');
      const check = el('input', { type: 'checkbox', checked: item.done, ariaLabel: 'Done' });
      const text = el('input', { className: 'item-text', value: item.text, maxLength: 200, ariaLabel: 'Checklist item' });
      const gone = el('button', { type: 'button', textContent: '×', ariaLabel: 'Delete item' });

      check.onchange = () => {
        item.done = check.checked;
        save();
        showCount();
        drawProgress();
      };
      text.oninput = () => {
        item.text = text.value;
        save();
      };
      gone.onclick = () => {
        topic.items.splice(i, 1);
        save();
        renderTopics(subj, topic.id);
        drawProgress();
      };

      row.append(check, text, gone);
      list.append(row);
    });

    /* Add an item: Enter keeps the box focused, so you can type several in a row */
    const add = el('input', { className: 'add-item', placeholder: 'Add an item, press Enter', maxLength: 200, ariaLabel: 'New checklist item' });
    add.dataset.group = topic.id;
    add.onkeydown = e => {
      const value = add.value.trim();
      if (e.key !== 'Enter' || e.isComposing || !value) return;
      topic.items.push({ text: value, done: false });
      save();
      renderTopics(subj, topic.id);
      drawProgress();
    };
    const addRow = el('div', { className: 'add-row' });
    addRow.append(add);

    body.append(tools, list, addRow);
    showCount();
    group.append(summary, body);
    group.ontoggle = () => (group.open ? open.add(topic.id) : open.delete(topic.id));
    animateTopic(group, summary, body);
    container.append(group);
  });

  /* Add a new dropdown */
  const newRow = el('div', { className: 'add-row topic-add' });
  const newName = el('input', { className: 'add-topic', placeholder: 'New dropdown name', maxLength: 60, ariaLabel: 'New dropdown name' });
  const newButton = el('button', { type: 'button', textContent: 'Add dropdown' });

  const createTopic = () => {
    const title = newName.value.trim();
    if (!title) return newName.focus();
    const topic = { id: uid(), title, items: [] };
    subj.topics.push(topic);
    open.add(topic.id);
    save();
    renderTopics(subj, topic.id);
  };

  newButton.onclick = createTopic;
  newName.onkeydown = e => {
    if (e.key === 'Enter' && !e.isComposing) createTopic();
  };
  newRow.append(newName, newButton);
  container.append(newRow);

  if (focusId) {
    const target = [...container.querySelectorAll('.add-item')].find(input => input.dataset.group === focusId);
    if (target) target.focus();
  }
}

/* Builds the card, side menu panel, upload lists and video lists for one subject */
function createSubjectUi(subj) {
  const id = subj.id;

  /* Card in the subjects row */
  const button = el('button', { className: 'subject', textContent: subj.name });
  button.dataset.panel = id;
  button.setAttribute('aria-expanded', 'false');
  $('subs').append(button);
  setupSubjectButton(button);

  /* Side menu panel, built like the ones in index.html */
  const panel = el('div', { className: 'subject-panel', id: 'panel-' + id, hidden: true });
  const tabs = el('div', { className: 'tabs' });
  [['topics', 'Topics'], ['materials', 'Materials'], ['videos', 'Videos']].forEach(([tab, name], i) => {
    const tabButton = el('button', { textContent: name });
    tabButton.dataset.tab = tab;
    tabButton.setAttribute('aria-pressed', i === 0);
    tabs.append(tabButton);
  });

  const topics = el('div');
  const materials = el('div', { hidden: true });
  const videos = el('div', { hidden: true });
  topics.dataset.content = 'topics';
  materials.dataset.content = 'materials';
  videos.dataset.content = 'videos';

  const materialsHint = el('p', { textContent: 'Nothing here yet. Use the upload button in "My subjects" to add a PDF or TXT file.' });
  const videosHint = el('p', { textContent: 'No videos yet. Use the upload button in "My subjects" to paste a YouTube link.' });
  materials.append(materialsHint);
  videos.append(videosHint);

  const remove = el('button', { className: 'delete-subject', textContent: 'Delete this subject' });
  remove.onclick = () => removeSubject(subj);

  panel.append(el('h2', { textContent: subj.name }), tabs, topics, materials, videos, remove);
  side.querySelector('.side-inner').append(panel);

  wireTabs(panel);
  setupMaterials(panel);
  setupLinks(panel);
  upPanels[id].hint = materialsHint;
  linkPanels[id].hint = videosHint;
  drawUploads(id);
  drawLinks(id);
  renderTopics(subj);
}

/* Deletes a subject along with its files, links and page elements */
async function removeSubject(subj) {
  const id = subj.id;
  const files = uploads.filter(file => file.subject === id);
  const links = data.links.filter(link => link.subject === id);
  const extras = [];
  if (files.length) extras.push(files.length + (files.length === 1 ? ' file' : ' files'));
  if (links.length) extras.push(links.length + (links.length === 1 ? ' video link' : ' video links'));

  const message = 'Delete "' + subj.name + '" with all its topics' +
    (extras.length ? ', ' + extras.join(' and ') : '') + '? This can\'t be undone.';
  if (!confirm(message)) return;

  try {
    for (const file of files) {
      await fileStore('readwrite', store => store.delete(file.id));
      dropFile(file.id);
    }
  } catch (error) {
    return alert("Couldn't delete this subject's uploaded files. Nothing else was removed.");
  }

  closeViewer(id);
  for (let i = uploads.length - 1; i >= 0; i--) {
    if (uploads[i].subject === id) uploads.splice(i, 1);
  }
  data.links = data.links.filter(link => link.subject !== id);
  data.subjects = data.subjects.filter(other => other !== subj);
  save();

  if (!$('panel-' + id).hidden) showSubject(null);

  const button = document.querySelector('[data-panel="' + id + '"]');
  button.closest('.subject-card').remove();
  $('panel-' + id).remove();
  [$('up-subject'), $('link-subject')].forEach(select => {
    [...select.options].filter(option => option.value === id).forEach(option => option.remove());
  });
  $('bar-' + id)?.remove();
  delete upPanels[id];
  delete linkPanels[id];
  delete openGroups[id];
}

/* The "+" button and its popup */
function closeSubjectPop() {
  subjectPop.hidden = true;
  $('add-subject').setAttribute('aria-expanded', 'false');
}

$('add-subject').onclick = () => {
  if (!subjectPop.hidden) return closeSubjectPop();

  closePopup();
  $('subject-name').value = '';
  $('subject-status').textContent = '';
  subjectPop.hidden = false;
  $('add-subject').setAttribute('aria-expanded', 'true');
  $('subject-name').focus();
};

$('subject-cancel').onclick = () => {
  closeSubjectPop();
  $('add-subject').focus();
};

/* Validates the name, then creates and opens the new subject */
function addSubject() {
  const name = $('subject-name').value.trim().replace(/\s+/g, ' ');
  const say = message => ($('subject-status').textContent = message);

  if (!name) return say('Type a name for the subject.');

  const taken = [...document.querySelectorAll('.subject')]
    .some(button => button.textContent.trim().toLowerCase() === name.toLowerCase());
  if (taken) return say('That name is taken. If you deleted it, restore it in Config.');

  const subj = { id: 'custom-' + uid(), name, topics: [] };
  data.subjects.push(subj);
  save();
  createSubjectUi(subj);
  drawProgress();
  closeSubjectPop();

  /* Scroll the row to the new card, and open its menu ready for the first dropdown */
  $('subs').scrollTo({ left: $('subs').scrollWidth, behavior: 'smooth' });
  showSubject(subj.id);
  $('panel-' + subj.id).querySelector('.add-topic').focus();
}

$('subject-add').onclick = addSubject;

$('subject-name').onkeydown = e => {
  if (e.key === 'Enter' && !e.isComposing) addSubject();
};

document.addEventListener('click', e => {
  if (subjectPop.hidden || subjectPop.contains(e.target) || $('add-subject').contains(e.target)) return;
  closeSubjectPop();
});

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || subjectPop.hidden) return;
  closeSubjectPop();
  $('add-subject').focus();
});

/* Scroll the subjects row sideways with the mouse wheel, but let the page scroll at either end */
$('subs').addEventListener('wheel', e => {
  const box = $('subs');
  if (box.scrollWidth <= box.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;

  const step = e.deltaY * (e.deltaMode === 1 ? 40 : 1);
  const atStart = box.scrollLeft <= 0 && step < 0;
  const atEnd = box.scrollLeft + box.clientWidth >= box.scrollWidth - 1 && step > 0;
  if (atStart || atEnd) return;

  e.preventDefault();
  box.scrollBy({ left: step, behavior: 'auto' });
}, { passive: false });

data.subjects.forEach(createSubjectUi);



/* ======================================================================
   14. PROGRESS CHART
   One bar per subject: done / total.
   ====================================================================== */
/* Progress bar chart */
/* Counts finished items and updates every bar */
function drawProgress() {
  /* Built-in subjects count their ticked topics; your own subjects count their checklist items */
  const subjects = Object.entries(TOPICS).map(([subject, topics]) => {
    const keys = topics.flatMap(([title, items]) =>
      items.map(item => subject + '|' + title + '|' + item)
    );
    return {
      id: subject,
      name: document.querySelector('[data-panel="' + subject + '"]').textContent,
      done: keys.filter(key => data.ticks[key]).length,
      total: keys.length
    };
  });

  data.subjects.forEach(subj => {
    const items = subj.topics.flatMap(topic => topic.items);
    subjects.push({
      id: subj.id,
      name: subj.name,
      done: items.filter(item => item.done).length,
      total: items.length
    });
  });

  subjects.forEach(({ id, name, done, total }) => {
    let row = $('bar-' + id);

    if (!row) {
      const track = el('div', { className: 'track' });
      row = el('div', { id: 'bar-' + id, className: 'bar-row' });
      track.append(el('div', { className: 'fill' }));
      row.append(el('span'), track, el('span', { className: 'count' }));
      $('chart').append(row);
    }

    row.firstChild.textContent = name;
    row.querySelector('.fill').style.width = (total ? (done / total) * 100 : 0) + '%';
    row.querySelector('.count').textContent = done + '/' + total;
  });
}

drawProgress();

/* Deleting built-in subjects. They are only hidden, so ticks, files and links are kept for restoring */
const BUILT_IN = Object.keys(TOPICS);
data.removed = Array.isArray(data.removed) ? data.removed.filter(id => BUILT_IN.includes(id)) : [];

function applyRemoved() {
  BUILT_IN.forEach(id => {
    const gone = data.removed.includes(id);
    const display = gone ? 'none' : '';

    document.querySelector('.subject[data-panel="' + id + '"]').closest('.subject-card').style.display = display;
    $('bar-' + id).style.display = display;

    [$('up-subject'), $('link-subject')].forEach(select => {
      const option = [...select.options].find(o => o.value === id);
      option.hidden = option.disabled = gone;
    });
  });

  /* Never leave a deleted subject selected in the upload popup */
  [$('up-subject'), $('link-subject')].forEach(select => {
    const chosen = select.selectedOptions[0];
    if (!chosen || chosen.disabled) select.selectedIndex = [...select.options].findIndex(o => !o.disabled);
  });

  $('restore-subjects').hidden = !data.removed.length;
}

BUILT_IN.forEach(id => {
  const remove = el('button', { type: 'button', className: 'delete-subject', textContent: 'Delete this subject' });

  remove.onclick = () => {
    const name = $('panel-' + id).querySelector('h2').textContent;
    if (!confirm('Delete "' + name + '"? You can bring it back from Config.')) return;
    data.removed.push(id);
    save();
    showSubject(null);
    applyRemoved();
  };
  $('panel-' + id).append(remove);
});

$('restore-subjects').onclick = () => {
  data.removed = [];
  save();
  applyRemoved();
};

applyRemoved();



/* ======================================================================
   15. TO-DO LIST
   Add, tick and delete tasks.
   ====================================================================== */
/* To-do list */
/* Rebuilds the to-do list from data.tasks */
function drawTasks() {
  const items = data.tasks.map((task, i) => {
    const item = el('li');
    const check = el('input', { type: 'checkbox', checked: task.done, ariaLabel: task.text });
    const text = el('span', { textContent: task.text });
    const remove = el('button', { textContent: '×', ariaLabel: 'Delete ' + task.text });

    check.onchange = () => {
      task.done = check.checked;
      save();
    };
    remove.onclick = () => {
      data.tasks.splice(i, 1);
      save();
      drawTasks();
    };

    item.append(check, text, remove);
    return item;
  });
  $('list').replaceChildren(...items);
}

$('task').onkeydown = e => {
  const value = e.target.value.trim();
  if (e.key === 'Enter' && !e.isComposing && value) {
    data.tasks.push({ text: value, done: false });
    e.target.value = '';
    save();
    drawTasks();
  }
};

drawTasks();



/* ======================================================================
   16. STUDY CALENDAR
   Month view plus an hour-by-hour plan.
   ====================================================================== */
/* Study plan: a month calendar (Dec 2026 to Dec 2099). Click a day to plan it hour by hour. */
(function () {
  const MONTHS = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const FIRST = { y: 2026, m: 11 };
  const LAST = { y: 2099, m: 11 };
  const MAX_TEXT = 200;

  const index = (y, m) => y * 12 + m;
  const inRange = (y, m) => index(y, m) >= index(FIRST.y, FIRST.m) && index(y, m) <= index(LAST.y, LAST.m);
  const isPlain = value => value && typeof value === 'object' && !Array.isArray(value);
  const hourLabel = h => (h % 12 || 12) + (h < 12 ? ' AM' : ' PM');

  /* Same key format as the old calendar (2027-1-5), so earlier day notes still show up */
  const keyOf = (y, m, d) => y + '-' + (m + 1) + '-' + d;

  /* Saved data: data.days has one note per day, data.hours has the hourly plans */
  if (!isPlain(data.days)) data.days = {};

  const cleanHours = {};
  if (isPlain(data.hours)) {
    Object.keys(data.hours).forEach(key => {
      const day = data.hours[key];
      if (!/^\d{4}-\d{1,2}-\d{1,2}$/.test(key) || !isPlain(day)) return;

      const kept = {};
      Object.keys(day).forEach(h => {
        if (/^([0-9]|1[0-9]|2[0-3])$/.test(h) && typeof day[h] === 'string' && day[h].trim()) {
          kept[h] = day[h].slice(0, MAX_TEXT);
        }
      });
      if (Object.keys(kept).length) cleanHours[key] = kept;
    });
  }
  data.hours = cleanHours;

  const hasPlans = key =>
    (typeof data.days[key] === 'string' && !!data.days[key].trim()) ||
    (!!data.hours[key] && Object.keys(data.hours[key]).length > 0);

  /* Today, kept inside the range the calendar covers */
  function today() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    if (index(y, m) < index(FIRST.y, FIRST.m)) return { y: FIRST.y, m: FIRST.m, d: 1 };
    if (index(y, m) > index(LAST.y, LAST.m)) return { y: LAST.y, m: LAST.m, d: 31 };
    return { y, m, d: now.getDate() };
  }

  const grid = $('cal-grid');
  const monthSelect = $('cal-month');
  const yearSelect = $('cal-year');
  const prevButton = $('cal-prev');
  const nextButton = $('cal-next');
  const hoursBox = $('hours');
  const note = $('day-note');

  let selected = today();
  let view = { y: selected.y, m: selected.m };
  const selectedKey = () => keyOf(selected.y, selected.m, selected.d);

  for (let y = FIRST.y; y <= LAST.y; y++) yearSelect.append(el('option', { value: y, textContent: y }));

  /* The hour rows are built once and refilled for each day */
  const rows = [];
  for (let h = 0; h < 24; h++) {
    const id = 'hour-' + h;
    const label = el('label', { htmlFor: id, textContent: hourLabel(h) });
    const input = el('input', { id, maxLength: MAX_TEXT, autocomplete: 'off' });
    const row = el('div', { className: 'hour' });

    input.oninput = () => {
      const key = selectedKey();
      const day = data.hours[key] || (data.hours[key] = {});
      if (input.value.trim()) day[h] = input.value; else delete day[h];
      if (!Object.keys(day).length) delete data.hours[key];
      save();
      refreshDot();
    };

    /* Enter moves down to the next hour */
    input.onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing && rows[h + 1]) rows[h + 1].input.focus();
    };

    row.append(label, input);
    hoursBox.append(row);
    rows.push({ row, label, input });
  }

  note.oninput = () => {
    const key = selectedKey();
    if (note.value.trim()) data.days[key] = note.value; else delete data.days[key];
    save();
    refreshDot();
  };

  /* Shows or hides the little dot under the chosen day */
  function refreshDot() {
    const button = grid.querySelector('.selected');
    if (button) button.classList.toggle('has', hasPlans(selectedKey()));
  }

  function renderNav() {
    monthSelect.replaceChildren(...MONTHS.map((name, m) =>
      el('option', { value: m, textContent: name, disabled: !inRange(view.y, m) })
    ));
    monthSelect.value = view.m;
    yearSelect.value = view.y;
    prevButton.disabled = index(view.y, view.m) <= index(FIRST.y, FIRST.m);
    nextButton.disabled = index(view.y, view.m) >= index(LAST.y, LAST.m);
  }

  /* Six weeks, Sunday first, with the days around the month shown faded */
  function renderGrid() {
    const now = new Date();
    const todayKey = keyOf(now.getFullYear(), now.getMonth(), now.getDate());
    const chosen = selectedKey();
    const chosenInView = selected.y === view.y && selected.m === view.m;
    const tabKey = chosenInView ? chosen : keyOf(view.y, view.m, 1);
    const startOffset = -new Date(view.y, view.m, 1).getDay();

    const heads = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((letter, i) =>
      el('div', { className: 'dow', textContent: letter, title: WEEKDAYS[i] })
    );

    const days = [];
    for (let i = 0; i < 42; i++) {
      const date = new Date(view.y, view.m, 1 + startOffset + i);
      const y = date.getFullYear();
      const m = date.getMonth();
      const d = date.getDate();
      const key = keyOf(y, m, d);
      const out = m !== view.m;

      const button = el('button', {
        type: 'button',
        textContent: d,
        disabled: !inRange(y, m),
        tabIndex: key === tabKey && !out ? 0 : -1,
        className: 'cal-day' + (out ? ' out' : '') + (key === todayKey ? ' today' : '') +
          (key === chosen ? ' selected' : '') + (hasPlans(key) ? ' has' : '')
      });
      button.dataset.y = y;
      button.dataset.m = m;
      button.dataset.d = d;
      button.setAttribute('aria-pressed', key === chosen);
      button.setAttribute('aria-label', WEEKDAYS[date.getDay()] + ', ' + d + ' ' + MONTHS[m] + ' ' + y +
        (key === todayKey ? ' (today)' : ''));
      if (key === todayKey) button.setAttribute('aria-current', 'date');
      days.push(button);
    }

    grid.replaceChildren(...heads, ...days);
  }

  /* Fills the right side with the chosen day */
  function loadDay() {
    const key = selectedKey();
    const date = new Date(selected.y, selected.m, selected.d);
    const now = new Date();
    const isToday = keyOf(now.getFullYear(), now.getMonth(), now.getDate()) === key;
    const plans = data.hours[key] || {};

    $('day-title').textContent = WEEKDAYS[date.getDay()] + ', ' + selected.d + ' ' + MONTHS[selected.m] + ' ' + selected.y;
    note.value = typeof data.days[key] === 'string' ? data.days[key] : '';

    rows.forEach((r, h) => {
      r.input.value = plans[h] || '';
      r.label.classList.toggle('now', isToday && h === now.getHours());
    });

    /* Scroll to the current hour, the first planned hour, or 6 AM */
    const firstPlanned = rows.findIndex((r, h) => plans[h]);
    const target = isToday ? now.getHours() : firstPlanned >= 0 ? firstPlanned : 6;
    hoursBox.scrollTop = Math.max(0, rows[target].row.offsetTop - 4);
  }

  function select(y, m, d, focus) {
    selected = { y, m, d };
    view = { y, m };
    renderNav();
    renderGrid();
    loadDay();
    if (focus) grid.querySelector('.selected').focus();
  }

  function showMonth(change) {
    const next = Math.min(Math.max(index(view.y, view.m) + change, index(FIRST.y, FIRST.m)), index(LAST.y, LAST.m));
    view = { y: Math.floor(next / 12), m: next % 12 };
    renderNav();
    renderGrid();
  }

  prevButton.onclick = () => showMonth(-1);
  nextButton.onclick = () => showMonth(1);

  monthSelect.onchange = () => showMonth(index(view.y, Number(monthSelect.value)) - index(view.y, view.m));
  yearSelect.onchange = () => showMonth(index(Number(yearSelect.value), view.m) - index(view.y, view.m));

  $('cal-today').onclick = () => {
    const t = today();
    select(t.y, t.m, t.d, false);
  };

  grid.onclick = e => {
    const button = e.target.closest('.cal-day');
    if (!button || button.disabled) return;
    /* e.detail is 0 for a keyboard press: keep the focus on the day */
    select(Number(button.dataset.y), Number(button.dataset.m), Number(button.dataset.d), e.detail === 0);
  };

  /* Arrow keys move one day (left, right) or one week (up, down) */
  grid.onkeydown = e => {
    const button = e.target.closest('.cal-day');
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!button || !step) return;

    e.preventDefault();
    const date = new Date(Number(button.dataset.y), Number(button.dataset.m), Number(button.dataset.d) + step);
    if (inRange(date.getFullYear(), date.getMonth())) select(date.getFullYear(), date.getMonth(), date.getDate(), true);
  };

  /* A new day may have started while the tab was hidden */
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') renderGrid();
  });

  renderNav();
  renderGrid();
  loadDay();
})();



/* ======================================================================
   17. SEND TO FOLDER
   Saves an AI answer as a TXT file.
   ====================================================================== */
/* "Send to folder...?" under an AI answer: saves it as a .txt file in a subject's Materials */
const sendPop = $('send-pop');
let sendTarget = null;
let lastFolder = '';

function closeSendPop() {
  sendPop.hidden = true;
  sendTarget = null;
}

function openSendPop(link, target) {
  const select = $('send-subject');
  const shown = document.querySelector('.subject-panel:not([hidden])');
  const openSubject = shown && side.classList.contains('open') ? shown.id.replace('panel-', '') : '';

  /* Every subject, built-in or your own, as it is right now */
  select.replaceChildren(...[...document.querySelectorAll('.subject')]
    .filter(button => !data.removed.includes(button.dataset.panel))
    .map(button =>
    el('option', { value: button.dataset.panel, textContent: button.textContent })
  ));
  const wanted = [openSubject, lastFolder].find(id => id && [...select.options].some(o => o.value === id));
  if (wanted) select.value = wanted;

  sendTarget = target;
  $('send-status').textContent = '';
  $('send-go').disabled = false;
  sendPop.hidden = false;

  /* Place it next to the link, kept inside the window */
  const box = link.getBoundingClientRect();
  const left = Math.min(Math.max(8, box.left), window.innerWidth - sendPop.offsetWidth - 8);
  const fitsBelow = box.bottom + 6 + sendPop.offsetHeight <= window.innerHeight;
  sendPop.style.left = left + 'px';
  sendPop.style.top = (fitsBelow ? box.bottom + 6 : Math.max(8, box.top - sendPop.offsetHeight - 6)) + 'px';
  select.focus();
}

/* Adds the small "Send to folder...?" text to the end of an AI answer */
function addSendLink(bubble, question, reply) {
  const row = el('span', { className: 'send-row' });
  const link = el('button', { type: 'button', className: 'send-link', textContent: 'Send to folder...?' });
  const status = el('span', { className: 'send-status' });
  const target = { question, reply, status };

  link.onclick = () => (sendTarget === target ? closeSendPop() : openSendPop(link, target));
  row.append(link, status);
  bubble.append(row);
}

$('send-cancel').onclick = closeSendPop;

$('send-go').onclick = async () => {
  const target = sendTarget;
  const subject = $('send-subject').value;
  const say = message => ($('send-status').textContent = message);
  if (!target) return;
  if (!subject || !upPanels[subject]) return say('Pick a subject first.');

  try { navigator.storage?.persist?.(); } catch (error) {}

  const short = target.question.replace(/\s+/g, ' ').trim();
  const record = {
    id: uid(),
    subject,
    kind: 'md',
    title: 'AI answer: ' + short.slice(0, 40) + (short.length > 40 ? '…' : ''),
    blob: new Blob(['Question:\n' + target.question + '\n\nAnswer:\n' + target.reply + '\n'], { type: 'text/markdown' }),
    added: Date.now()
  };

  $('send-go').disabled = true;
  try {
    await fileStore('readwrite', store => store.put(record));
  } catch (error) {
    $('send-go').disabled = false;
    return say(error && error.name === 'QuotaExceededError'
      ? 'Not enough storage space in this browser.'
      : "Couldn't save the file in this browser.");
  }

  uploads.push(record);
  pushFile(record);
  drawUploads(subject);
  lastFolder = subject;
  target.status.textContent = '✓ Saved to ' + $('send-subject').selectedOptions[0].textContent + ' › Materials';
  closeSendPop();
};

document.addEventListener('click', e => {
  if (sendPop.hidden || sendPop.contains(e.target) || e.target.closest('.send-link')) return;
  closeSendPop();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !sendPop.hidden) closeSendPop();
});

$('messages').addEventListener('scroll', closeSendPop);
window.addEventListener('resize', closeSendPop);



/* ======================================================================
   18. AI CHAT
   Attachments, messages and requests to the server.
   ====================================================================== */
/* AI friend */
const chat = [];
let waiting = false;

/* Files attached to the next question */
const ASK_TYPES = {
  pdf: 'application/pdf', txt: 'text/plain',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp'
};
const ASK_MAX_FILES = 4;
const ASK_MAX_FILE = 10 * 1024 * 1024;
const ASK_MAX_TOTAL = 14 * 1024 * 1024;
let attached = [];

const askType = file => ASK_TYPES[file.name.split('.').pop().toLowerCase()];
const askSay = message => ($('ask-status').textContent = message);

function drawAttached() {
  $('attachments').hidden = !attached.length;
  $('attachments').replaceChildren(...attached.map(file => {
    const chip = el('div', { className: 'chip' });
    const remove = el('button', { type: 'button', textContent: '×', ariaLabel: 'Remove ' + file.name });

    remove.onclick = () => {
      attached.splice(attached.indexOf(file), 1);
      drawAttached();
      askSay('');
    };

    chip.append(el('span', { textContent: file.name, title: file.name }), remove);
    return chip;
  }));
}

const toBase64 = file => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1]);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

$('attach').onclick = () => $('ask-files').click();

$('ask-files').onchange = () => {
  const picked = [...$('ask-files').files];
  let problem = '';
  $('ask-files').value = '';

  picked.forEach(file => {
    const total = attached.reduce((sum, other) => sum + other.size, 0);

    if (!askType(file)) problem = 'Only PDF, TXT, PNG, JPG and WEBP files can be sent.';
    else if (!file.size) problem = file.name + ' is empty.';
    else if (attached.length >= ASK_MAX_FILES) problem = 'You can attach up to ' + ASK_MAX_FILES + ' files.';
    else if (file.size > ASK_MAX_FILE) problem = file.name + ' is bigger than 10 MB.';
    else if (total + file.size > ASK_MAX_TOTAL) problem = 'Your files add up to more than 14 MB.';
    else attached.push(file);
  });

  drawAttached();
  askSay(problem);
};

/* Adds a chat bubble and scrolls to it */
function addMessage(who, text) {
  const bubble = el('div', { className: 'message ' + who, textContent: text });
  $('messages').append(bubble);
  $('messages').scrollTop = $('messages').scrollHeight;
  return bubble;
}

/* Groq can't take PDFs, so the text is read here first. Its free plan only allows
   a few thousand tokens a minute, so only this many characters are sent per question. */
const GROQ_TEXT_CAP = 12000;

async function pdfText(file, limit) {
  const pdfjs = await import('/lib/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/lib/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  let text = '';

  for (let n = 1; n <= doc.numPages && text.length < limit; n++) {
    const page = await (await doc.getPage(n)).getTextContent();
    text += '\n[Page ' + n + ']\n' + page.items.map(item => item.str + (item.hasEOL ? '\n' : ' ')).join('');
  }
  return text.trim();
}

/* Turns the picked files into what the server expects for the chosen service */
async function prepareFiles(list, provider) {
  if (provider !== 'groq') {
    return { cut: false, files: await Promise.all(list.map(async file => ({
      name: file.name,
      mime: askType(file),
      data: await toBase64(file)
    }))) };
  }

  const files = [];
  let room = GROQ_TEXT_CAP;
  let cut = false;

  for (const file of list) {
    const mime = askType(file);

    if (mime.startsWith('image/')) {
      files.push({ name: file.name, mime, data: await toBase64(file) });
      continue;
    }
    if (room <= 0) {
      files.push({ name: file.name, mime: 'text/plain', text: '(Not included: the size limit was reached.)' });
      cut = true;
      continue;
    }

    let text = mime === 'application/pdf' ? await pdfText(file, room) : await file.text();
    if (!text.trim()) throw new Error(file.name + ' has no text to read (is it a scanned PDF?).');
    if (text.length > room) {
      text = text.slice(0, room);
      cut = true;
    }
    room -= text.length;
    files.push({ name: file.name, mime: 'text/plain', text });
  }
  return { files, cut };
}

/* Sends the question and recent history, then shows the reply */
async function askFriend(question) {
  if (waiting) return;
  if (!question) {
    if (attached.length) askSay('Type a question to go with your file.');
    return;
  }

  waiting = true;
  const sending = attached;
  attached = [];
  drawAttached();
  askSay('');
  $('ask').value = '';
  addMessage('user', question + sending.map(file => '\n📎 ' + file.name).join(''));
  const bubble = addMessage('model', 'Thinking...');

  try {
    const provider = aiSettings ? aiSettings.provider : 'gemini';
    const { files, cut } = await prepareFiles(sending, provider);
    if (cut) askSay("Groq's free plan is small, so only the first part of your files was sent.");

    /* Tell the AI the file names too, so follow-up questions make sense */
    const text = question + (files.length ? '\n\n[Attached: ' + files.map(f => f.name).join(', ') + ']' : '');
    const message = files.length ? { role: 'user', text, files } : { role: 'user', text };
    const recent = [...chat.slice(-10), message];

    /* Only the newest message with files carries them, so requests stay small */
    const newest = recent.map(m => !!m.files).lastIndexOf(true);
    const messages = recent.map((m, i) => (i === newest ? m : { role: m.role, text: m.text }));

    const response = await fetch('/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);

    renderMarkdown(bubble, result.reply);
    addSendLink(bubble, question, result.reply);
    chat.push(message, { role: 'model', text: result.reply });
  } catch (error) {
    /* A TypeError from fetch means the server couldn't be reached at all */
    bubble.textContent = error instanceof TypeError
      ? 'Could not reach the server. Check that server.js is still running.'
      : 'Could not get a reply: ' + (error.message || 'unknown error');

    /* Give the question and files back so nothing has to be retyped or re-picked */
    if (!$('ask').value) $('ask').value = question;
    if (!attached.length) {
      attached = sending;
      drawAttached();
    }
  }

  waiting = false;
}

$('ask').onkeydown = e => {
  if (e.key === 'Enter' && !e.isComposing) askFriend($('ask').value.trim());
};



/* ======================================================================
   19. CHARACTER AND SOUNDS
   Sound effects and sprite animation.
   ====================================================================== */
/* Sound effects for the character and the timer buttons */
const SFX_NAMES = ['whenclicked', 'whenbuttons_clicked'];
const SFX_VOLUME = 1; /* 0 (silent) to 1 (full) */
const SFX = {};

SFX_NAMES.forEach(name => {
  SFX[name] = new Audio('sounds/' + name + '.wav');
  SFX[name].preload = 'auto';
  SFX[name].volume = SFX_VOLUME;
});

/* Plays a sound from the start. Resolves to false if the browser blocked it */
function playSfx(name) {
  const sound = SFX[name];
  sound.currentTime = 0;
  return sound.play().then(() => true, () => false);
}


/* Character animations: [number of frames, milliseconds per frame] */
const ANIMS = {
  fall: [6, 140], idle: [5, 140], click: [13, 140], start: [5, 140],
  during: [2, 250], end: [8, 140], after: [8, 140], ring: [6, 140]
};
const FRAME_WIDTH = 160;
const buddy = $('buddy');
let frameTimer;
let current = 'fall';

/* Keep every sprite sheet loaded, so switching animations never shows a blank frame */
const sheets = {};
Object.keys(ANIMS).forEach(name => {
  sheets[name] = new Image();
  sheets[name].src = 'sprites/' + name + '.png';
});

let playId = 0;

/* Loops forever, unless "then" is given: it plays once and calls "then" */
function play(name, then) {
  const [count, speed] = ANIMS[name];
  let frame = 0;
  const id = ++playId;
  current = name;
  clearTimeout(frameTimer);

  const step = () => {
    if (frame === count) {
      if (then) return then();
      frame = 0;
    }
    buddy.style.backgroundPosition = -frame * FRAME_WIDTH + 'px 0';
    frame++;
    frameTimer = setTimeout(step, speed);
  };

  /* The old animation keeps showing until the new sheet is ready to draw */
  sheets[name].decode().catch(() => {}).then(() => {
    if (id !== playId) return;
    buddy.style.backgroundImage = 'url("sprites/' + name + '.png")';
    step();
  });
}

/* Fall from the sky when the page loads */
function fallIn() {
  play('fall', () => play('idle'));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  buddy.animate(
    [{ transform: 'translateY(-100vh)' }, { transform: 'translateY(0)' }],
    { duration: 420, easing: 'ease-in' }
  );
}



/* ======================================================================
   20. TIMER
   Countdown, alarm and character reactions.
   ====================================================================== */
/* Timer */
const units = ['hour', 'min', 'sec'];
const boxes = units.map(unit => $('t-' + unit));
let timerState = 'idle';
let setTime = 0;
let endTime = 0;
let ticker;
let ringer;
let audio;

const pad = n => String(n).padStart(2, '0');

function showMenu(open) {
  $('timer').hidden = !open;
}

function clampBox(box) {
  const n = parseInt(box.value, 10) || 0;
  box.value = pad(Math.min(Math.max(n, 0), Number(box.dataset.max)));
}

function showTime(total) {
  boxes[0].value = pad(Math.floor(total / 3600));
  boxes[1].value = pad(Math.floor(total / 60) % 60);
  boxes[2].value = pad(total % 60);
}

/* Fallback ringing sound: two short beeps (used if the alarm file can't play) */
function beep() {
  [0, 0.25].forEach(delay => {
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = 880;
    volume.gain.value = 0.15;
    tone.connect(volume).connect(audio.destination);
    tone.start(audio.currentTime + delay);
    tone.stop(audio.currentTime + delay + 0.18);
  });
}

/* Alarm sound: loops until Stop or X is pressed */
const alarm = new Audio('sounds/thirdsancuary.mp3');
alarm.loop = true;
alarm.preload = 'auto';

function startAlarm() {
  alarm.currentTime = 0;
  alarm.play().catch(() => {
    /* File missing or blocked: use the beeps instead */
    if (timerState !== 'ringing') return;
    beep();
    ringer = setInterval(beep, 1000);
  });
}

function stopAlarm() {
  alarm.pause();
  alarm.currentTime = 0;
}

function setTimerState(state) {
  timerState = state;
  $('mode-watch').disabled = state !== 'idle';
  boxes.forEach(box => (box.disabled = state !== 'idle'));
  document.querySelectorAll('.arrow').forEach(arrow => (arrow.disabled = state !== 'idle'));
  $('t-set').textContent = { idle: 'Set', running: 'Cancel', ringing: 'Stop' }[state];
  $('t-status').textContent = state === 'ringing' ? "Time's up!" : '';
}

function resetTimer() {
  clearInterval(ticker);
  clearInterval(ringer);
  stopAlarm();
  showTime(setTime);
  setTimerState('idle');
  play('idle');
}

/* Updates the countdown and starts ringing at zero */
function tick() {
  const left = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
  showTime(left);
  if (left > 0) return;

  clearInterval(ticker);
  setTimerState('ringing');
  if (window.pauseMusic) window.pauseMusic();
  showMenu(true);
  startAlarm();
  play('end', () => play('after', () => play('ring')));
}

buddy.onclick = () => {
  playSfx('whenclicked');
  if (!$('timer').hidden) return;
  if (timerState === 'running' || watchRunning) return showMenu(true);
  if (current === 'idle') {
    play('click', () => {
      play('idle');
      showMenu(true);
    });
  }
};

/* Any button inside the timer box makes the button sound */
$('timer').addEventListener('click', e => {
  const button = e.target.closest('button');
  if (button && !button.disabled) playSfx('whenbuttons_clicked');
});

$('t-close').onclick = () => {
  if (timerState === 'ringing') resetTimer();
  showMenu(false);
};

$('t-set').onclick = () => {
  if (timerState === 'ringing') {
    resetTimer();
    showMenu(false);
    return;
  }
  if (timerState === 'running') return resetTimer();

  boxes.forEach(clampBox);
  setTime = boxes[0].value * 3600 + boxes[1].value * 60 + Number(boxes[2].value);

  if (setTime === 0) {
    $('t-status').textContent = 'Pick a time first';
    return;
  }

  /* Browsers only allow sound after a click, so start audio here */
  audio = audio || new AudioContext();
  audio.resume();

  /* Unlock the alarm file with a silent play, so it can ring later */
  alarm.muted = true;
  alarm.play().then(() => {
    if (timerState !== 'ringing') stopAlarm();
    alarm.muted = false;
  }).catch(() => (alarm.muted = false));

  endTime = Date.now() + setTime * 1000;
  setTimerState('running');
  ticker = setInterval(tick, 250);
  play('start', () => play('during'));
};

document.querySelectorAll('.arrow').forEach(arrow => {
  arrow.onclick = () => {
    const box = $('t-' + arrow.dataset.unit);
    const count = Number(box.dataset.max) + 1;
    box.value = pad((Number(box.value) + Number(arrow.dataset.step) + count) % count);
  };
});

boxes.forEach(box => (box.onchange = () => clampBox(box)));

/* Stopwatch: counts up, using the clock so it stays accurate in a background tab */
let watchRunning = false;
let watchStart = 0;  /* when the current run began */
let watchSaved = 0;  /* milliseconds from earlier runs, before pausing */
let watchTicker;

const watchElapsed = () => watchSaved + (watchRunning ? Date.now() - watchStart : 0);

function showWatch() {
  const ms = watchElapsed();
  const total = Math.floor(ms / 1000);
  $('sw-time').textContent = pad(Math.floor(total / 3600)) + ':' + pad(Math.floor(total / 60) % 60) +
    ':' + pad(total % 60) + '.' + Math.floor(ms / 100) % 10;
}

function updateWatchButtons() {
  $('sw-start').textContent = watchRunning ? 'Pause' : watchSaved ? 'Resume' : 'Start';
  $('sw-reset').disabled = !watchElapsed();
  /* No switching to the timer while the stopwatch is counting */
  $('mode-timer').disabled = watchRunning;
}

$('sw-start').onclick = () => {
  if (watchRunning) {
    watchSaved = watchElapsed();
    watchRunning = false;
    clearInterval(watchTicker);
    play('idle');
  } else {
    watchStart = Date.now();
    watchRunning = true;
    watchTicker = setInterval(showWatch, 100);
    play('start', () => play('during'));
  }
  showWatch();
  updateWatchButtons();
};

$('sw-reset').onclick = () => {
  clearInterval(watchTicker);
  watchRunning = false;
  watchSaved = 0;
  play('idle');
  showWatch();
  updateWatchButtons();
};

function showMode(watch) {
  $('countdown').hidden = watch;
  $('stopwatch').hidden = !watch;
  $('mode-timer').setAttribute('aria-pressed', !watch);
  $('mode-watch').setAttribute('aria-pressed', watch);
}

$('mode-timer').onclick = () => showMode(false);
$('mode-watch').onclick = () => showMode(true);

fallIn();



/* ======================================================================
   21. MUSIC PLAYER
   Plays the songs in the "music" folder (server.js lists them). The icons are
   drawn from the grids below: an X is a filled pixel.
   ====================================================================== */
(function () {
  const audio = $('p-audio');
  const volume = $('p-volume');
  const seek = $('p-seek');
  const buttons = ['p-prev', 'p-play', 'p-next'].map($);

  const ICONS = {
    speaker: ['....X.....', '...XX..X..', 'XXXXX...X.', 'XXXXX.X.X.', 'XXXXX.X.X.',
              'XXXXX.X.X.', 'XXXXX...X.', '...XX..X..', '....X.....'],
    muted: ['....X.....', '...XX.....', 'XXXXX.X..X', 'XXXXX..XX.', 'XXXXX..XX.',
            'XXXXX.X..X', 'XXXXX.....', '...XX.....', '....X.....'],
    play: ['X.......', 'XX......', 'XXX.....', 'XXXX....', 'XXXXX...',
           'XXXXX...', 'XXXX....', 'XXX.....', 'XX......', 'X.......'],
    pause: Array(10).fill('XXX..XXX'),
    prev: ['X......X', 'X.....XX', 'X....XXX', 'X...XXXX', 'X..XXXXX',
           'X..XXXXX', 'X...XXXX', 'X....XXX', 'X.....XX', 'X......X'],
    next: ['X......X', 'XX.....X', 'XXX....X', 'XXXX...X', 'XXXXX..X',
           'XXXXX..X', 'XXXX...X', 'XXX....X', 'XX.....X', 'X......X']
  };

  /* One rectangle for each run of filled pixels in a row */
  function pixelIcon(rows, scale) {
    const rects = rows.map((row, y) =>
      [...row.matchAll(/X+/g)].map(m => '<rect x="' + m.index + '" y="' + y + '" width="' + m[0].length + '" height="1"/>').join('')
    ).join('');
    return '<svg viewBox="0 0 ' + rows[0].length + ' ' + rows.length + '" width="' + rows[0].length * scale +
      '" height="' + rows.length * scale + '" aria-hidden="true">' + rects + '</svg>';
  }

  let songs = [];
  let index = 0;
  let seeking = false;

  const setPercent = (input, value, max) => input.style.setProperty('--p', (max ? (value / max) * 100 : 0) + '%');

  function showVolume() {
    audio.volume = volume.value / 100;
    setPercent(volume, volume.value, 100);
    const quiet = audio.muted || audio.volume === 0;
    $('p-mute').innerHTML = pixelIcon(quiet ? ICONS.muted : ICONS.speaker, 2);
    $('p-mute').setAttribute('aria-label', quiet ? 'Unmute' : 'Mute');
  }

  function showPlay() {
    $('p-play').innerHTML = pixelIcon(audio.paused ? ICONS.play : ICONS.pause, 3);
    $('p-play').setAttribute('aria-label', audio.paused ? 'Play' : 'Pause');
  }

  function say(text) {
  const moving = el('span', { textContent: text });
  $('p-title').replaceChildren(moving);
  $('p-title').title = text;
}

  function loadSong(i, autoplay) {
    index = (i + songs.length) % songs.length;
    audio.src = '/music/' + encodeURIComponent(songs[index]);
    say(songs[index].replace(/\.[^.]+$/, '').replace(/_/g, ' '));
    seek.value = 0;
    setPercent(seek, 0, 1);
    if (autoplay) audio.play().catch(() => {});
  }

  /* Settings and buttons */
  volume.value = data.volume ?? 70;
  showVolume();
  showPlay();
  $('p-prev').innerHTML = pixelIcon(ICONS.prev, 3);
  $('p-next').innerHTML = pixelIcon(ICONS.next, 3);

  volume.oninput = () => {
    audio.muted = false;
    data.volume = Number(volume.value);
    save();
    showVolume();
  };

  $('p-mute').onclick = () => {
    audio.muted = !audio.muted;
    showVolume();
  };

  $('p-play').onclick = () => {
    if (audio.paused) audio.play().catch(() => say("Can't play this file"));
    else audio.pause();
  };

  $('p-next').onclick = () => loadSong(index + 1, !audio.paused);

  $('p-prev').onclick = () => {
    if (audio.currentTime > 3) audio.currentTime = 0;
    else loadSong(index - 1, !audio.paused);
  };

  /* The bar follows the song, and dragging it jumps to that spot */
  seek.onpointerdown = () => (seeking = true);
  seek.onpointerup = () => (seeking = false);

  seek.oninput = () => {
    setPercent(seek, seek.value, 1000);
    if (Number.isFinite(audio.duration)) audio.currentTime = (seek.value / 1000) * audio.duration;
  };

  audio.ontimeupdate = () => {
    if (seeking || !Number.isFinite(audio.duration)) return;
    seek.value = Math.round((audio.currentTime / audio.duration) * 1000);
    setPercent(seek, seek.value, 1000);
  };

  audio.onplay = audio.onpause = showPlay;

  audio.onended = () => {
    if (songs.length > 1) return loadSong(index + 1, true);
    audio.currentTime = 0;
    audio.play().catch(() => {});
  };

  audio.onerror = () => say("Can't play this file");

  /* The timer calls this when it rings, so the alarm can be heard */
  window.pauseMusic = () => audio.pause();

  /* Find the songs */
  fetch('/music')
    .then(response => response.json())
    .then(list => {
      songs = list;
      if (!songs.length) return say('Put songs in the music folder');
      buttons.concat(seek).forEach(item => (item.disabled = false));
      loadSong(0, false);
    })
    .catch(() => say('Open the page with start.bat'));
})();


/* ======================================================================
   22. HELP TOUR
   Step-by-step tutorial that highlights each feature.
   ====================================================================== */
/* Help: a step-by-step tour that dims everything except the feature being explained */
(function () {
  /* What a step can do to the page before it is shown */
  const openSubject = (id, tab) => {
    showSubject(id);
    $('panel-' + id).querySelector('[data-tab="' + tab + '"]').click();
  };
  const openFirst = tab => {
    const first = [...document.querySelectorAll('.subject')].find(b => !data.removed.includes(b.dataset.panel));
    if (first) openSubject(first.dataset.panel, tab);
  };
  const openConfig = () => {
    $('panel').hidden = false;
    $('config').setAttribute('aria-expanded', 'true');
  };
  const openUpload = () => {
    uploadPop.hidden = false;
    $('upload-open').setAttribute('aria-expanded', 'true');
  };
  const openAddSubject = () => {
    subjectPop.hidden = false;
    $('add-subject').setAttribute('aria-expanded', 'true');
  };
  const label = id => $(id).closest('label');
  const customButton = () => document.querySelector('.subject[data-panel^="custom-"]');

  const STEPS = [
    {
      title: 'Welcome to the study space!',
      text: 'This tour shows every part of this app, one step at a time. Use the <b>‹</b> and <b>›</b> buttons or the <kbd>←</kbd> <kbd>→</kbd> keys to move, and <kbd>Esc</kbd> to leave. You can open it again any time with <b>? Help</b>.',
      target: '#help'
    },
    {
      title: 'Your subjects',
      text: 'Each card is a subject. Click its name to open its menu on the right, and click again to close it. The three small icons jump straight to <b>Topics</b>, <b>Materials</b> or <b>Videos</b>. If you have lots of subjects, scroll this row sideways with the mouse wheel.',
      target: '#subs'
    },
    {
      title: 'Topics: your checklists',
      text: 'Topics are dropdowns. Open one and tick each item when you finish it. The numbers after a name, like 2/9, count how many topics you have finished from the dropdown. Everything saves by itself.',
      before: () => openFirst('topics'),
      target: '#side'
    },
    {
      title: 'Track your progress',
      text: 'Every tick you make in Topics fills these bars. Each subject shows done / total, so you can see what is left to study.',
      target: '.prog'
    },
    {
      title: 'Materials: papers and your files',
      text: 'The Materials tab shows that subject\'s past papers. Files you added yourself are listed under <b>My uploads</b>: click a title to read it right here, and press × to delete it.',
      before: () => openFirst('materials'),
      target: '#side'
    },
    {
      title: 'Videos',
      text: 'The Videos tab plays the subject\'s YouTube playlist. Videos you add yourself appear under <b>My videos</b>. If a video says it is unavailable, use the <b>Open on YouTube</b> link above the player.',
      before: () => openFirst('videos'),
      target: '#side'
    },
    {
      title: 'The upload button',
      text: 'This button adds your own files and YouTube videos. Press it to open the upload window, which the next two steps explain.',
      target: '#upload-open'
    },
    {
      title: 'Add a PDF or text file',
      text: '<b>Upload:</b> choose a PDF or TXT file (up to 50 MB). <b>Send to:</b> pick the subject. <b>Title:</b> optional, it uses the file name if you leave it empty. Press <b>Add to materials</b> and it appears in that subject\'s Materials › My uploads.',
      before: openUpload,
      target: () => [uploadPop.querySelector('.up-row'), $('up-add')]
    },
    {
      title: 'Add a YouTube video',
      text: 'Paste a YouTube video or playlist link, pick the subject, and press <b>Add to videos</b>. It shows up in that subject\'s Videos › My videos.',
      before: openUpload,
      target: () => [uploadPop.querySelectorAll('.up-row')[3], $('link-add')]
    },
    {
      title: 'Make your own subject',
      text: 'Press <b>+</b>, type a name such as Biology, and press <b>Add</b>. Your new subject gets its own card and menu. The <b>X</b> button cancels.',
      before: openAddSubject,
      target: ['#add-subject', '#subject-pop']
    },
    {
      title: 'Build your own topics',
      text: 'In your own subject you make the checklists yourself: type a name and press <b>Add dropdown</b>, then add items inside it. ▲ ▼ reorder dropdowns, × deletes one, and <b>Delete this subject</b> at the bottom of the menu removes the subject. Your items count in the progress bars too.',
      before: () => {
        const own = customButton();
        if (own) openSubject(own.dataset.panel, 'topics');
      },
      target: () => (customButton() ? '#side' : '#add-subject')
    },
    {
      title: 'To-do list',
      text: 'Type a task and press <b>Enter</b>. Tick it when it is done, or press × to delete it.',
      target: '.todo'
    },
    {
      title: 'Study plan: pick a day',
      text: 'Use ‹ › or the month and year boxes to move around, and <b>Today</b> to jump back. Click any day to plan it. With the keyboard, <kbd>←</kbd> <kbd>→</kbd> move by a day and <kbd>↑</kbd> <kbd>↓</kbd> by a week. A dot under a date means it has plans.',
      target: '.month-pane'
    },
    {
      title: 'Study plan: plan the day',
      text: 'Write a note for the whole day, or fill in the hours below it. Press <b>Enter</b> to jump to the next hour. It saves as you type.',
      target: '.day-pane'
    },
    {
      title: 'Your AI friend',
      text: 'Ask a study question and press <b>Enter</b>. The 📎 button attaches up to 4 files (PDF, TXT, PNG, JPG or WEBP) for the AI to use. Under each answer, <b>Send to folder…?</b> saves the question and answer as a text file in a subject\'s Materials. The AI friend needs an API key, which the Config steps below explain.',
      target: '.ai'
    },
    {
      title: 'cute timer guy',
      text: 'Click the guy to open the timer. Type the time or use ▲ ▼, then press <b>Set</b>. When time is up, an alarm plays until you press <b>Stop</b> or <b>×</b>. <b>Cancel</b> stops a running timer. Pressing × while it counts down only hides the timer, so click him to bring it back. There is also a stopwatch, which counts up and can be paused and reset.',
      before: () => showMenu(true),
      target: '#stage'
    },
    {
      title: 'Config',
      text: 'Config holds your settings. Press <b>⚙️ Config</b> to open or close it.',
      before: openConfig,
      target: '.header-tools'
    },
    {
      title: 'Customization',
      text: 'Switch <b>Dark mode</b> or <b>High contrast</b> on or off (high contrast overrides themes), pick a <b>Theme</b> (Default, Theme 1, Theme 2 or Theme 3), choose a <b>Font</b>, and drag <b>Text size</b> from 75% to 150%. The numbered themes put a moving picture behind the page, and <b>Background blur</b> (0 to 100) softens it. Changes apply straight away and are saved.',
      before: openConfig,
      target: () => [label('dark'), label('contrast'), label('skin'), label('blur'), label('font'), label('size')]
    },
    {
      title: 'AI service and API keys',
      text: 'Do not change these settings unless you know what you are doing. An API key has already been provided for you, if it does not work, try making another API key from the AI services. The AI friend needs an <b>API key</b>, a private code that lets this app talk to an AI service for you. <b>Gemini</b> (Google) and <b>Groq</b> both have free plans with limits. Choose which one to use in <b>AI service</b>.',
      before: openConfig,
      target: () => label('ai-provider')
    },
    {
      title: 'Get a Gemini key',
      text: 'Open <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">aistudio.google.com/apikey</a>, sign in with your Google account, create an API key and copy it.',
      before: openConfig,
      target: '.ai-note'
    },
    {
      title: 'Get a Groq key',
      text: 'Open <a href="https://console.groq.com/keys" target="_blank" rel="noopener">console.groq.com/keys</a>, sign up or log in, create an API key and copy it straight away. Groq only shows it once.',
      before: openConfig,
      target: '.ai-note'
    },
    {
      title: 'Paste your key',
      text: 'Choose the matching AI service, then paste the key into <b>API key</b>. The box hides what you type. The key is stored in <code>ai-settings.json</code> next to server.js on your computer and never goes into the web page, so never share that file.',
      before: openConfig,
      target: () => label('ai-key')
    },
    {
      title: 'Model',
      text: '<b>Model</b> is which AI answers you. The default already works, so leave it unless you know another model name. Clear the box and press Save to go back to the default.',
      before: openConfig,
      target: () => label('ai-model')
    },
    {
      title: 'Save, remove and test',
      text: 'Press <b>Save</b> (or <kbd>Enter</kbd> in the key box). <b>Saved.</b> appears when it worked. <b>Remove key</b> deletes the saved key. Then ask your AI friend something to test it. A message like "did not accept the API key" means the key is wrong, and "free limit" means wait a minute.',
      before: openConfig,
      target: ['.ai-buttons', '#ai-status']
    },
    {
      title: 'Backup',
      text: '<b>Export backup</b> downloads a file with your tasks, ticks, notes, video links, own subjects and settings. <b>Import backup</b> restores one and replaces what you have now. Uploaded PDF and TXT files are not inside it: they are saved in the <code>my-data/files</code> folder.',
      before: openConfig,
      target: '.backup'
    },
    {
      title: 'Your data is saved for you',
      text: 'Everything you do is saved automatically, in the browser and in the <code>my-data</code> folder next to server.js. Keep the black window from start.bat open while you study. If the AI says it cannot reach the server, that window was closed.',
      target: null
    },
    {
      title: 'That\'s everything!',
      text: 'You\'re ready to study. Open this tour again any time with <b>? Help</b>.',
      target: '#help'
    }
  ];

  let open = false;
  let index = 0;
  let saved = null;
  let spot = '';
  let frameId = 0;

  /* The tour's own screen: a click shield, the bright hole, and the card */
  const root = el('div', { id: 'tour', hidden: true });
  const shield = el('div', { className: 'tour-shield' });
  const hole = el('div', { className: 'tour-hole none' });
  const card = el('div', { className: 'tour-card' });
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'tour-title');
  card.innerHTML =
    '<button id="tour-x" type="button" aria-label="Close tutorial">×</button>' +
    '<div class="tour-body" aria-live="polite"><h2 id="tour-title"></h2><p id="tour-text"></p></div>' +
    '<div class="tour-nav">' +
    '<button id="tour-prev" type="button" aria-label="Previous step">‹</button>' +
    '<span id="tour-step"></span>' +
    '<button id="tour-next" type="button" aria-label="Next step">›</button>' +
    '</div>';
  root.append(shield, hole, card);
  document.body.append(root);

  /* Remember how the page looked, so closing the tour puts everything back */
  function snapshot() {
    const shown = document.querySelector('.subject-panel:not([hidden])');
    return {
      subject: side.classList.contains('open') && shown ? shown.id.replace('panel-', '') : null,
      tabs: [...document.querySelectorAll('.subject-panel')].map(panel => panel.querySelector('[data-tab][aria-pressed="true"]')),
      config: !$('panel').hidden,
      timer: !$('timer').hidden,
      x: window.scrollX,
      y: window.scrollY
    };
  }

  function restore() {
    closePopup();
    closeSubjectPop();
    $('panel').hidden = !saved.config;
    $('config').setAttribute('aria-expanded', String(saved.config));
    if (timerState !== 'ringing') showMenu(saved.timer);
    saved.tabs.forEach(button => {
      if (button && button.getAttribute('aria-pressed') !== 'true') button.click();
    });
    showSubject(saved.subject);
  }

  const shown = element => {
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
  };

  function targets(step) {
    const list = typeof step.target === 'function' ? step.target() : step.target;
    return [].concat(list || [])
      .flatMap(item => (typeof item === 'string' ? [...document.querySelectorAll(item)] : item ? [item] : []))
      .filter(shown);
  }

  function unionOf(elements) {
    if (!elements.length) return null;
    const boxes = elements.map(element => element.getBoundingClientRect());
    const left = Math.min(...boxes.map(b => b.left));
    const top = Math.min(...boxes.map(b => b.top));
    const right = Math.max(...boxes.map(b => b.right));
    const bottom = Math.max(...boxes.map(b => b.bottom));
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }

  /* Puts the bright hole over the feature and the card beside it */
  function layout(box) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 6;
    const gap = 16;
    const margin = 12;

    hole.classList.toggle('none', !box);
    hole.style.left = Math.round(box ? box.left - pad : vw / 2) + 'px';
    hole.style.top = Math.round(box ? box.top - pad : vh / 2) + 'px';
    hole.style.width = Math.round(box ? box.width + pad * 2 : 0) + 'px';
    hole.style.height = Math.round(box ? box.height + pad * 2 : 0) + 'px';

    const w = card.offsetWidth;
    const h = card.offsetHeight;
    const clampX = x => Math.min(Math.max(margin, x), vw - w - margin);
    const clampY = y => Math.min(Math.max(margin, y), vh - h - margin);
    let left = (vw - w) / 2;
    let top = (vh - h) / 2;

    if (box) {
      const centerX = clampX(box.left + box.width / 2 - w / 2);
      const centerY = clampY(box.top + box.height / 2 - h / 2);
      const spots = {
        below: [box.bottom + pad + gap + h + margin <= vh, centerX, box.bottom + pad + gap],
        above: [box.top - pad - gap - h >= margin, centerX, box.top - pad - gap - h],
        right: [box.right + pad + gap + w + margin <= vw, box.right + pad + gap, centerY],
        left: [box.left - pad - gap - w >= margin, box.left - pad - gap - w, centerY]
      };
      const choice = spots[spot] && spots[spot][0] ? spot : ['below', 'above', 'right', 'left'].find(name => spots[name][0]);

      if (choice) {
        spot = choice;
        [, left, top] = spots[choice];
      } else {
        /* No free space beside it: use the edge farthest from the feature */
        spot = '';
        left = centerX;
        top = box.top + box.height / 2 > vh * 0.6 ? margin : vh - h - margin;
      }
    }

    card.style.left = Math.round(left) + 'px';
    card.style.top = Math.round(top) + 'px';
  }

  function frame() {
    if (!open) return;
    layout(unionOf(targets(STEPS[index])));
    frameId = requestAnimationFrame(frame);
  }

  function show(number) {
    index = Math.min(Math.max(number, 0), STEPS.length - 1);
    const step = STEPS[index];
    const last = index === STEPS.length - 1;

    spot = '';
    restore();
    if (step.before) step.before();

    $('tour-title').textContent = step.title;
    $('tour-text').innerHTML = step.text;
    $('tour-step').textContent = 'Step ' + (index + 1) + ' of ' + STEPS.length;
    $('tour-prev').disabled = index === 0;
    $('tour-next').textContent = last ? 'Done' : '›';
    $('tour-next').classList.toggle('done', last);
    $('tour-next').setAttribute('aria-label', last ? 'Finish tutorial' : 'Next step');

    const active = document.activeElement;
    if (!card.contains(active) || active.disabled) $('tour-next').focus({ preventScroll: true });

    /* Bring the feature into view (the loop keeps the hole on it while things move) */
    requestAnimationFrame(() => {
      const found = targets(step);
      const box = unionOf(found);
      if (!box) return;
      found[0].scrollIntoView({
        block: box.height > window.innerHeight * 0.6 ? 'nearest' : 'center',
        inline: 'nearest',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
      });
    });
  }

  function start() {
    if (open) return;
    closeSendPop();
    saved = snapshot();
    open = true;
    root.hidden = false;
    hole.classList.add('snap');
    card.classList.add('snap');
    show(0);
    frame();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      hole.classList.remove('snap');
      card.classList.remove('snap');
    }));
  }

  function close() {
    if (!open) return;
    open = false;
    cancelAnimationFrame(frameId);
    root.hidden = true;
    restore();
    window.scrollTo({ left: saved.x, top: saved.y, behavior: 'auto' });
    $('help').focus({ preventScroll: true });
  }

  $('help').onclick = start;
  $('tour-x').onclick = close;
  $('tour-prev').onclick = () => show(index - 1);
  $('tour-next').onclick = () => (index === STEPS.length - 1 ? close() : show(index + 1));

  /* Clicks on the tour must not reach the page's "click outside closes the popup" handlers */
  ['click', 'pointerdown', 'mousedown'].forEach(type => root.addEventListener(type, e => e.stopPropagation()));

  /* Keep the page from scrolling under the tour (the tour scrolls it for you) */
  shield.addEventListener('wheel', e => e.preventDefault(), { passive: false });

  /* Arrow keys move through the steps, Esc leaves, Tab stays inside the card */
  document.addEventListener('keydown', e => {
    if (!open) return;
    e.stopPropagation();

    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (index < STEPS.length - 1) show(index + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      show(index - 1);
    } else if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
    } else if (e.key === 'Tab') {
      const items = [...card.querySelectorAll('button:not(:disabled), a[href]')];
      const first = items[0];
      const last = items[items.length - 1];
      const inside = card.contains(document.activeElement);

      if (e.shiftKey && (!inside || document.activeElement === first)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
        e.preventDefault();
        first.focus();
      }
    }
  }, true);
})();