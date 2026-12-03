'use strict';
/*  Try the Look. — run on your own computer (Node 18+, no dependencies)
 *
 *    ADMIN_PASSWORD='something-long' node server.js
 *
 *  Site: http://localhost:3000/   Admin: http://localhost:3000/admin
 *  Data is kept in ./data (DATA_DIR to change). See README.md for all settings.
 */
const http = require('http'), fs = require('fs'), path = require('path');
const app = require('./app.cjs');

const PORT = +process.env.PORT || 3000;
const DIR = __dirname;
const DATA_DIR = process.env.DATA_DIR || path.join(DIR, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });

/* files in data/, written atomically (tmp + rename), one write at a time per file */
const queues = {};
const file = name => path.join(DATA_DIR, name);
const storage = {
  async read(name) {
    try { return JSON.parse(await fs.promises.readFile(file(name), 'utf8')); }
    catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  },
  write(name, obj) {
    const f = file(name), s = JSON.stringify(obj);
    queues[name] = (queues[name] || Promise.resolve()).then(() =>
      fs.promises.writeFile(f + '.tmp', s, { mode: 0o600 }).then(() => fs.promises.rename(f + '.tmp', f)));
    return queues[name];
  },
};

const pageFile = n => fs.readFileSync(path.join(DIR, 'public', n), 'utf8');
app.init(storage, { index: pageFile('index.html'), admin: pageFile('admin.html') });

http.createServer((req, res) => { app.handle(req, res); }).listen(PORT, () => {
  console.log(`Site:  http://localhost:${PORT}/\nAdmin: http://localhost:${PORT}/admin`);
  console.log(`WhatsApp relay: ${app.waReady() ? 'on' : 'off (chats are answered in the admin Chats tab)'} · Google: ${app.googleReady() ? 'on' : 'off'} · Apple: ${app.appleReady() ? 'on' : 'off'}`);
  if (app.generatedPassword) console.log(`\nNo ADMIN_PASSWORD set — temporary password for this run: ${app.generatedPassword}\n`);
});
