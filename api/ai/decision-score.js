import { readBody, decisionScore } from './_engine.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method tidak diizinkan.' });
  const [status, data] = await decisionScore(readBody(req));
  return res.status(status).json(data);
}
