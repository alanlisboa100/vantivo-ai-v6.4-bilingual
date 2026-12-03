import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { orderId } = req.body || {};
    if (!orderId) return res.status(400).json({ error: 'orderId obrigatório.' });

    const token = (req.headers.authorization || '').replace('Bearer ', '').trim();
    if (!token) return res.status(401).json({ error: 'Não autorizado.' });

    const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const { data: userRes, error: authErr } = await sb.auth.getUser(token);
    if (authErr || !userRes?.user) return res.status(401).json({ error: 'Sessão inválida.' });

    const { data: profile } = await sb.from('profiles').select('is_admin, email').eq('id', userRes.user.id).single();
    const isAdmin = profile?.is_admin || (process.env.ADMIN_EMAIL && profile?.email === process.env.ADMIN_EMAIL);
    if (!isAdmin) return res.status(403).json({ error: 'Acesso restrito ao administrador.' });

    const { data, error } = await sb.rpc('approve_point_order', { p_order_id: orderId });
    if (error) return res.status(400).json({ error: error.message });

    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
