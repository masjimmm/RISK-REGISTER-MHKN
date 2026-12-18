import { readBody, semanticSearch } from './_engine.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method tidak diizinkan.' });
  const [status, data] = semanticSearch(readBody(req));
  return res.status(status).json(data);
}
