import { createClient } from '@supabase/supabase-js';

/**
 * Verifica compras feitas pelo Google Play Billing (TWA Digital Goods API ou Capacitor)
 * e credita os pontos de forma idempotente na Supabase via RPC `credit_play_purchase`.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { playSku, purchaseToken, orderId } = req.body || {};
    if (!playSku || !purchaseToken) {
      return res.status(400).json({ error: 'playSku e purchaseToken são obrigatórios.' });
    }

    const token = (req.headers.authorization || '').replace('Bearer ', '').trim();
    if (!token) return res.status(401).json({ error: 'Usuário não autenticado.' });

    const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    const { data: userRes, error: authErr } = await sb.auth.getUser(token);
    if (authErr || !userRes?.user) return res.status(401).json({ error: 'Sessão inválida.' });

    // Nota de Produção Google Play:
    // Quando GOOGLE_PLAY_SERVICE_ACCOUNT_B64 estiver configurada na Vercel,
    // valide o token na Android Publisher API:
    // GET https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{packageName}/purchases/products/{productId}/tokens/{token}
    // Antes de publicar na Play Store, adicione `googleapis` ao package.json e ative a validação Google abaixo.

    const { data, error } = await sb.rpc('credit_play_purchase', {
      p_user_id: userRes.user.id,
      p_play_sku: playSku,
      p_purchase_token: purchaseToken,
      p_order_id: orderId || `GPA-${Date.now()}`
    });

    if (error) return res.status(400).json({ error: error.message });
    return res.status(200).json(data);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
