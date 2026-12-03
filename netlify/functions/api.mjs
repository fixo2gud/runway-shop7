// Netlify function: runs the shop API, admin login, chat, account and WhatsApp webhook.
// Data is stored with Netlify Blobs (store name "runway").
import { getStore } from '@netlify/blobs';
import app from '../../app.cjs';
import adapter from '../../lib/web-adapter.cjs';

const storage = {
  async read(name) {
    // a failed read must throw, never return "empty": an empty result would be saved back over real data
    return await getStore('runway').get(name, { type: 'json' });
  },
  async write(name, obj) {
    await getStore('runway').setJSON(name, obj);
  },
};

app.init(storage, { index: null, admin: null });
const run = adapter.makeHandler(app.handle);

export default async (request, context) => run(request, context);

export const config = { path: ['/api/*', '/auth/*', '/webhook/*', '/media/*'] };
