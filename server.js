/* ======================================================================
   server.js  -  CONTENTS (search for a heading to jump to it)
    1. Setup
    2. Saved data
    3. AI settings
    4. Allowed files
    5. Gemini
    6. Groq
    7. Request helpers
    8. Routes
    9. Start
   ====================================================================== */

/* Local server for the study space and its AI friend */

/* ======================================================================
   1. SETUP
   Node modules, port and file locations.
   ====================================================================== */
/* Older Node versions cannot talk to the AI services */
if (Number(process.versions.node.split('.')[0]) < 18) {
  console.error('This app needs Node.js 18 or newer. Install the latest from https://nodejs.org');
  process.exit(1);
}

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const SETTINGS_FILE = path.join(__dirname, 'ai-settings.json');

/* Your tasks, notes, ticks and uploaded files are also saved here, so they survive
   the browser clearing its own storage */
const DATA_DIR = path.join(__dirname, 'my-data');
const DATA_FILE = path.join(DATA_DIR, 'study-data.json');
const FILE_DIR = path.join(DATA_DIR, 'files');
const MAX_SAVED_FILE = 52 * 1024 * 1024;
const ID_PATTERN = /^[a-z0-9]{6,40}$/;
fs.mkdirSync(FILE_DIR, { recursive: true });


/* ======================================================================
   2. SAVED DATA
   Reads and writes your data and puts it into the page.
   ====================================================================== */
function writeAtomic(file, content) {
  const temp = file + '.tmp';
  fs.writeFileSync(temp, content);
  fs.renameSync(temp, file);
}

function readSavedData() {
  try {
    const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : null;
  } catch (error) {
    return null;
  }
}

/* The page with your saved data placed inside it, so it is there before the script runs */
function pageWithData() {
  const json = JSON.stringify(readSavedData())
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  return html.replace('<script src="script.js"></script>', () =>
    '<script>window.__SAVED = ' + json + ';</script>\n<script src="script.js"></script>');
}

const FILE_TYPE_OF = { pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown' };
const fileMeta = id => path.join(FILE_DIR, id + '.json');
const fileBody = id => path.join(FILE_DIR, id + '.bin');


/* ======================================================================
   3. AI SETTINGS
   Providers, limits, saved keys and models.
   ====================================================================== */
/* The AI services you can pick in Config. "model" is the default; you can change it there too */
const PROVIDERS = {
  gemini: { name: 'Gemini', env: 'GEMINI_API_KEY', model: 'gemini-3.8-flash' },
  groq: { name: 'Groq', env: 'GROQ_API_KEY', model: 'openai/gpt-oss-120b' }
};
const SYSTEM_PROMPT = 'You are a friendly study helper. Answer clearly and briefly. Format with Markdown: short lists, **bold** for key terms, and tables only when they help. Write every formula in LaTeX: $...$ inline, and $$...$$ on its own lines for a displayed equation. Never write maths as plain text such as x^2 or sqrt(x), and do not use \\( \\) or \\[ \\]. If the person attaches files, use them to answer.';
const MAX_FILE_TEXT = 60000;
const VISION_MODEL = /qwen|llama-4|scout|maverick|vision/i;

/* Files the AI friend accepts, and the biggest request we take (Gemini allows about 20 MB) */
const FILE_TYPES = ['application/pdf', 'text/plain', 'image/png', 'image/jpeg', 'image/webp'];
const MAX_FILES = 4;
const MAX_BODY = 30 * 1024 * 1024;

/* Your choices from Config: the service, one key and one model per service.
   Saved in ai-settings.json next to this file, so the key never goes into the browser. */
let settings = { provider: 'gemini', keys: {}, models: {} };

/* A copy made with make-share-copy can come with a key already in shared-key.json.
   It is only a fallback: a key saved in Config wins, and Clear all data leaves it in place */
let shared = {};
try { shared = JSON.parse(fs.readFileSync(path.join(__dirname, 'shared-key.json'), 'utf8')) || {}; } catch (error) {}
if (PROVIDERS[shared.provider]) settings.provider = shared.provider;

try {
  const saved = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
  if (PROVIDERS[saved.provider]) settings.provider = saved.provider;
  Object.keys(PROVIDERS).forEach(id => {
    if (typeof saved.keys?.[id] === 'string') settings.keys[id] = saved.keys[id];
    if (typeof saved.models?.[id] === 'string') settings.models[id] = saved.models[id];
  });
} catch (error) {}

function saveSettings() {
  const temp = SETTINGS_FILE + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(settings, null, 2), { mode: 0o600 });
  fs.renameSync(temp, SETTINGS_FILE);
}

/* A key from Config wins; key.env still works as a fallback */
const getKey = id => settings.keys[id] || process.env[PROVIDERS[id].env] || shared.keys?.[id] || '';
const getModel = id => settings.models[id] || shared.models?.[id] || PROVIDERS[id].model;

/* What the page may know: never the keys themselves */
function publicSettings() {
  const providers = {};
  Object.entries(PROVIDERS).forEach(([id, info]) => {
    providers[id] = {
      name: info.name,
      hasKey: !!getKey(id),
      hasSavedKey: !!settings.keys[id],
      model: getModel(id),
      defaultModel: info.model
    };
  });
  return { provider: settings.provider, providers };
}


/* ======================================================================
   4. ALLOWED FILES
   The browser can only open what is listed here.
   ====================================================================== */
/* Only these files can be opened in the browser */
const FILES = {
  '/': ['index.html', 'text/html'],
  '/style.css': ['style.css', 'text/css'],
  '/script.js': ['script.js', 'text/javascript']
};

/* PDF reader (PDF.js) for services that can't take PDFs directly */
FILES['/lib/pdf.min.mjs'] = ['lib/pdf.min.mjs', 'text/javascript'];
FILES['/lib/pdf.worker.min.mjs'] = ['lib/pdf.worker.min.mjs', 'text/javascript'];

/* Past papers in the pdfs folder */
['english', 'bangla', 'maths', 'physics', 'chemistry', 'ict', 'fpm'].forEach(name => {
  FILES['/pdfs/' + name + '.pdf'] = ['pdfs/' + name + '.pdf', 'application/pdf'];
});

/* Formatting of AI answers: the reader script and the maths display (KaTeX) in lib/katex */
FILES['/markdown.js'] = ['markdown.js', 'text/javascript'];
const KATEX_TYPES = { js: 'text/javascript', css: 'text/css', woff2: 'font/woff2' };
['lib/katex', 'lib/katex/fonts'].forEach(dir => {
  try {
    fs.readdirSync(path.join(__dirname, dir)).forEach(name => {
      const type = KATEX_TYPES[name.split('.').pop()];
      if (type) FILES['/' + dir + '/' + name] = [dir + '/' + name, type];
    });
  } catch (error) {}
});

/* Songs for the music player: any audio file you put in the "music" folder */
const MUSIC_DIR = path.join(__dirname, 'music');
const MUSIC_TYPES = {
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg',
  m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', weba: 'audio/webm'
};
fs.mkdirSync(MUSIC_DIR, { recursive: true });

function musicList() {
  try {
    return fs.readdirSync(MUSIC_DIR)
      .filter(name => MUSIC_TYPES[name.split('.').pop().toLowerCase()] && fs.statSync(path.join(MUSIC_DIR, name)).isFile())
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  } catch (error) {
    return [];
  }
}

/* Sends a song in pieces, so big files don't fill memory and the player can skip around */
function sendSong(req, res, name) {
  const file = path.join(MUSIC_DIR, name);
  const type = MUSIC_TYPES[name.split('.').pop().toLowerCase()];

  fs.stat(file, (error, info) => {
    if (error) {
      res.writeHead(404);
      return res.end();
    }
    const size = info.size;
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    let start = 0;
    let end = size - 1;

    if (range && (range[1] || range[2])) {
      start = range[1] === '' ? Math.max(size - Number(range[2]), 0) : Number(range[1]);
      end = range[1] === '' || range[2] === '' ? size - 1 : Math.min(Number(range[2]), size - 1);
      if (start > end || start >= size) {
        res.writeHead(416, { 'Content-Range': 'bytes */' + size });
        return res.end();
      }
      res.writeHead(206, {
        'Content-Type': type,
        'Accept-Ranges': 'bytes',
        'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
        'Content-Length': end - start + 1
      });
    } else {
      res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': size });
    }

    if (size === 0) return res.end();
    const stream = fs.createReadStream(file, { start, end });
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });
}

/* Font files */
FILES['/determination.ttf'] = ['determination.ttf', 'font/ttf'];

/* Credits shown in Config */
FILES['/credits.txt'] = ['credits.txt', 'text/plain; charset=utf-8'];

/* Theme backgrounds (put your GIFs in the backgrounds folder) */
['theme1', 'theme2', 'theme3'].forEach(name => {
  FILES['/backgrounds/' + name + '.gif'] = ['backgrounds/' + name + '.gif', 'image/gif'];
});

/* Character sprites */
['fall', 'idle', 'click', 'start', 'during', 'end', 'after', 'ring'].forEach(name => {
  FILES['/sprites/' + name + '.png'] = ['sprites/' + name + '.png', 'image/png'];
});

/* Sounds */
FILES['/sounds/thirdsancuary.mp3'] = ['sounds/thirdsancuary.mp3', 'audio/mpeg'];
['whenclicked', 'whenbuttons_clicked'].forEach(name => {
  FILES['/sounds/' + name + '.wav'] = ['sounds/' + name + '.wav', 'audio/wav'];
});


/* ======================================================================
   5. GEMINI
   Formats the chat and calls Google.
   ====================================================================== */
/* One chat message as Gemini parts: its files first, then its text */
function toParts(message) {
  const files = Array.isArray(message.files) ? message.files.slice(0, MAX_FILES) : [];
  return [
    ...files
      .filter(f => f && FILE_TYPES.includes(f.mime) && typeof f.data === 'string' && f.data)
      .map(f => ({ inlineData: { mimeType: f.mime, data: f.data } })),
    { text: String(message.text || '') }
  ];
}

/* Send the chat to Gemini */
async function askGemini(messages) {
  const key = getKey('gemini');
  if (!key) throw new Error('No Gemini key yet. Open Config and paste one.');

  const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + getModel('gemini') + ':generateContent';

  let data;
  let response;

  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT }]
        },
        contents: messages.map(m => ({ role: m.role === 'model' ? 'model' : 'user', parts: toParts(m) }))
      })
    });
    data = await response.json();
  } catch (error) {
    if (error.name === 'TimeoutError') throw new Error('Gemini took too long to answer. Try again.');
    throw error;
  }

  if (!response.ok) throw new Error(data.error?.message || 'Gemini request failed');

  const parts = data.candidates?.[0]?.content?.parts || [];
  const text = parts.map(p => p.text || '').join('');
  if (text) return text;

  /* No text came back: say why when Gemini tells us */
  const blocked = data.promptFeedback?.blockReason;
  if (blocked) return 'Gemini blocked that question (' + blocked + '). Try rephrasing it.';
  const finish = data.candidates?.[0]?.finishReason;
  if (finish && finish !== 'STOP') return 'Gemini stopped without an answer (' + finish + '). Try rephrasing it.';
  return 'No reply. Try asking another way.';
}


/* ======================================================================
   6. GROQ
   Formats the chat and calls Groq.
   ====================================================================== */
/* One chat message for Groq: file text goes in front of the question; pictures only for vision models */
function toGroqContent(message, model) {
  const files = Array.isArray(message.files) ? message.files.slice(0, MAX_FILES) : [];
  const notes = [];
  const images = [];

  files.forEach(f => {
    if (!f || typeof f !== 'object') return;
    const name = String(f.name || 'file').slice(0, 120);

    if (typeof f.text === 'string') {
      notes.push('--- ' + name + ' ---\n' + f.text.slice(0, MAX_FILE_TEXT));
    } else if (typeof f.data === 'string' && /^image\//.test(f.mime) && FILE_TYPES.includes(f.mime)) {
      images.push(f);
    } else if (typeof f.data === 'string' && f.mime === 'text/plain') {
      notes.push('--- ' + name + ' ---\n' + Buffer.from(f.data, 'base64').toString('utf8').slice(0, MAX_FILE_TEXT));
    } else {
      notes.push('--- ' + name + ' ---\n(Groq could not read this file.)');
    }
  });

  const text = (notes.length ? notes.join('\n\n') + '\n\n' : '') + String(message.text || '');
  if (!images.length) return text;

  if (!VISION_MODEL.test(model)) {
    throw new Error('The Groq model "' + model + '" cannot look at pictures. Remove the picture, or change the model in Config.');
  }
  return [
    { type: 'text', text },
    ...images.map(f => ({ type: 'image_url', image_url: { url: 'data:' + f.mime + ';base64,' + f.data } }))
  ];
}

/* Send the chat to Groq (OpenAI-style API) */
async function askGroq(messages) {
  const key = getKey('groq');
  if (!key) throw new Error('No Groq key yet. Open Config and paste one.');

  const model = getModel('groq');
  const history = messages.map(m => ({
    role: m.role === 'model' ? 'assistant' : 'user',
    content: toGroqContent(m, model)
  }));

  let data;
  let response;

  try {
    response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...history]
      })
    });
    data = await response.json();
  } catch (error) {
    if (error.name === 'TimeoutError') throw new Error('Groq took too long to answer. Try again.');
    throw error;
  }

  if (!response.ok) {
    if (response.status === 401) throw new Error('Groq did not accept the API key. Check it in Config.');
    if (response.status === 429) throw new Error("Groq's free limit was reached. Wait a minute and try again.");
    if (response.status === 413) throw new Error('That was too much text for Groq. Try a smaller file.');
    throw new Error(data.error?.message || 'Groq request failed');
  }

  return data.choices?.[0]?.message?.content || 'No reply. Try asking another way.';
}


/* ======================================================================
   7. REQUEST HELPERS
   Picks the service and reads request bodies.
   ====================================================================== */
/* Ask whichever service is chosen in Config */
function ask(messages) {
  if (!Array.isArray(messages)) throw new Error('Bad request');
  return settings.provider === 'groq' ? askGroq(messages) : askGemini(messages);
}

/* Reads a small JSON request body */
function readJson(req, limit) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => {
      body += chunk;
      if (body.length > limit) {
        req.destroy();
        reject(new Error('Too big'));
      }
    });
    req.on('end', () => {
      try { resolve(JSON.parse(body)); } catch (error) { reject(new Error('Bad request')); }
    });
    req.on('error', reject);
  });
}


/* ======================================================================
   8. ROUTES
   /chat, /, /data, /files, /settings and static files.
   ====================================================================== */
/* Handle requests */
const server = http.createServer((req, res) => {
  const send = (status, type, body) => {
    const text = /^(text\/|application\/json)/.test(type);
    res.writeHead(status, {
      'Content-Type': text ? type + '; charset=utf-8' : type,
      'Content-Length': Buffer.byteLength(body)
    });
    res.end(body);
  };

  if (req.headers.host !== 'localhost:' + PORT) return send(403, 'text/plain', 'Forbidden');

  if (req.method === 'POST' && req.url === '/chat' && req.headers['content-type'] === 'application/json') {
    let body = '';
    let tooBig = false;
    req.setEncoding('utf8');
    req.on('data', chunk => {
      if (tooBig) return;
      body += chunk;
      if (body.length > MAX_BODY) {
        tooBig = true;
        body = '';
        send(413, 'application/json', JSON.stringify({ error: 'Those files are too big to send. Try fewer or smaller ones.' }));
      }
    });
    req.on('end', async () => {
      if (tooBig) return;
      try {
        const reply = await ask(JSON.parse(body).messages);
        send(200, 'application/json', JSON.stringify({ reply }));
      } catch (error) {
        console.error(error.message);
        send(500, 'application/json', JSON.stringify({ error: error.message }));
      }
    });
    return;
  }

  const pathname = req.url.split('?')[0];

  /* The page itself, with your saved data inside */
  if (req.method === 'GET' && pathname === '/') {
    try {
      const page = pageWithData();
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Length': Buffer.byteLength(page),
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'strict-origin-when-cross-origin'
      });
      return res.end(page);
    } catch (error) {
      return send(500, 'text/plain', 'Could not open index.html');
    }
  }

  /* Tasks, notes, ticks, links and settings */
  if (pathname === '/data' && req.method === 'POST' && req.headers['content-type'] === 'application/json') {
    readJson(req, 8 * 1024 * 1024).then(saved => {
      if (!saved || typeof saved !== 'object' || Array.isArray(saved)) throw new Error('Bad request');
      writeAtomic(DATA_FILE, JSON.stringify(saved));
      send(200, 'application/json', '{"ok":true}');
    }).catch(error => send(400, 'application/json', JSON.stringify({ error: error.message })));
    return;
  }

  /* Clear all data: saved data, uploaded files and AI settings with their keys */
  if (pathname === '/reset' && req.method === 'POST' && req.headers['content-type'] === 'application/json') {
    try {
      fs.rmSync(DATA_DIR, { recursive: true, force: true });
      [SETTINGS_FILE, SETTINGS_FILE + '.tmp'].forEach(file => fs.rmSync(file, { force: true }));
      fs.mkdirSync(FILE_DIR, { recursive: true });
      settings = { provider: PROVIDERS[shared.provider] ? shared.provider : 'gemini', keys: {}, models: {} };
      return send(200, 'application/json', '{"ok":true}');
    } catch (error) {
      console.error(error.message);
      return send(500, 'application/json', '{"error":"Could not clear the data"}');
    }
  }

  /* Uploaded PDF and TXT files */
  if (pathname === '/files' && req.method === 'GET') {
    const list = [];
    fs.readdirSync(FILE_DIR).filter(name => name.endsWith('.json')).forEach(name => {
      try { list.push(JSON.parse(fs.readFileSync(path.join(FILE_DIR, name), 'utf8'))); } catch (error) {}
    });
    return send(200, 'application/json', JSON.stringify(list));
  }

  const fileRoute = /^\/files\/([a-z0-9]{6,40})$/.exec(pathname);
  if (fileRoute && ID_PATTERN.test(fileRoute[1])) {
    const id = fileRoute[1];

    if (req.method === 'GET') {
      try {
        const meta = JSON.parse(fs.readFileSync(fileMeta(id), 'utf8'));
        return send(200, FILE_TYPE_OF[meta.kind] || 'application/octet-stream', fs.readFileSync(fileBody(id)));
      } catch (error) {
        return send(404, 'text/plain', 'Not found');
      }
    }

    if (req.method === 'DELETE') {
      [fileMeta(id), fileBody(id)].forEach(file => fs.rmSync(file, { force: true }));
      return send(200, 'application/json', '{"ok":true}');
    }

    if (req.method === 'PUT' && req.headers['content-type'] === 'application/octet-stream') {
      let meta;
      try {
        const m = JSON.parse(decodeURIComponent(req.headers['x-file-meta'] || ''));
        const ok = m && /^[\w-]{1,60}$/.test(m.subject) && FILE_TYPE_OF[m.kind] &&
          typeof m.title === 'string' && m.title.length <= 200 && Number.isFinite(m.added);
        if (!ok) throw new Error('bad meta');
        meta = { id, subject: m.subject, kind: m.kind, title: m.title, added: m.added };
      } catch (error) {
        return send(400, 'application/json', '{"error":"Bad request"}');
      }

      const chunks = [];
      let size = 0;
      let rejected = false;
      req.on('data', chunk => {
        if (rejected) return;
        size += chunk.length;
        if (size > MAX_SAVED_FILE) {
          rejected = true;
          chunks.length = 0;
          send(413, 'application/json', '{"error":"File too big"}');
        } else {
          chunks.push(chunk);
        }
      });
      req.on('end', () => {
        if (rejected) return;
        try {
          fs.writeFileSync(fileBody(id), Buffer.concat(chunks));
          writeAtomic(fileMeta(id), JSON.stringify(meta));
          send(200, 'application/json', '{"ok":true}');
        } catch (error) {
          send(500, 'application/json', '{"error":"Could not save the file"}');
        }
      });
      return;
    }
  }

  /* Config: which AI service, key and model */
  if (req.url === '/settings') {
    if (req.method === 'GET') return send(200, 'application/json', JSON.stringify(publicSettings()));

    if (req.method === 'POST' && req.headers['content-type'] === 'application/json') {
      readJson(req, 20000).then(change => {
        const fail = message => send(400, 'application/json', JSON.stringify({ error: message }));
        if (!change || typeof change !== 'object') return fail('Bad request');

        if (change.provider !== undefined && !PROVIDERS[change.provider]) return fail('Unknown AI service.');
        const id = change.provider || settings.provider;

        if (change.key !== undefined) {
          const key = String(change.key).trim();
          if (!/^[\w.-]{8,300}$/.test(key)) return fail("That doesn't look like an API key. Paste just the key.");
          settings.keys[id] = key;
        }
        if (change.clearKey === true) delete settings.keys[id];

        if (change.model !== undefined) {
          const model = String(change.model).trim();
          if (model && !/^[\w./:-]{1,100}$/.test(model)) return fail("That doesn't look like a model name.");
          if (model) settings.models[id] = model; else delete settings.models[id];
        }

        settings.provider = id;
        try {
          saveSettings();
        } catch (error) {
          return send(500, 'application/json', JSON.stringify({ error: "Couldn't save the settings file." }));
        }
        send(200, 'application/json', JSON.stringify(publicSettings()));
      }).catch(error => send(400, 'application/json', JSON.stringify({ error: error.message })));
      return;
    }
  }

  /* Music: the list of songs, then each song by its exact file name */
  if (req.method === 'GET' && pathname === '/music') {
    return send(200, 'application/json', JSON.stringify(musicList()));
  }
  if (req.method === 'GET' && pathname.startsWith('/music/')) {
    let name = '';
    try { name = decodeURIComponent(pathname.slice(7)); } catch (error) {}
    if (!musicList().includes(name)) return send(404, 'text/plain', 'Not found');
    return sendSong(req, res, name);
  }

  const file = FILES[req.url.split('?')[0]];
  if (!file) return send(404, 'text/plain', 'Not found');

  fs.readFile(path.join(__dirname, file[0]), (error, content) => {
    if (error) return send(404, 'text/plain', 'Not found');

    /* Audio needs byte ranges so the browser can loop and seek */
    const size = content.length;
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (range && (range[1] || range[2])) {
      const start = range[1] === '' ? Math.max(size - Number(range[2]), 0) : Number(range[1]);
      const end = range[1] === '' || range[2] === '' ? size - 1 : Math.min(Number(range[2]), size - 1);
      if (start > end || start >= size) {
        res.writeHead(416, { 'Content-Range': 'bytes */' + size });
        return res.end();
      }
      res.writeHead(206, {
        'Content-Type': file[1],
        'Accept-Ranges': 'bytes',
        'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
        'Content-Length': end - start + 1
      });
      return res.end(content.subarray(start, end + 1));
    }

    res.writeHead(200, {
      'Content-Type': file[1],
      'Accept-Ranges': 'bytes',
      'Content-Length': size,
      'Referrer-Policy': 'strict-origin-when-cross-origin'
    });
    res.end(content);
  });
});


/* ======================================================================
   9. START
   Runs on this computer only.
   ====================================================================== */
server.on('error', error => {
  if (error.code === 'EADDRINUSE') {
    console.error('Port ' + PORT + ' is already in use. The app may already be running: open http://localhost:' + PORT);
    console.error('If not, close the program using that port and start again.');
  } else {
    console.error(error.message);
  }
  process.exitCode = 1;
});

server.listen(PORT, 'localhost', () => {
  console.log('Open http://localhost:' + PORT);
  if (!getKey(settings.provider)) console.log('No ' + PROVIDERS[settings.provider].name + ' key yet. Paste one in Config on the page.');
});