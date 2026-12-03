import { createClient } from '@supabase/supabase-js';

const PRICING = {
  'nano-banana-2.1': { create: { '1k': 25, '2k': 40 }, edit: { '1k': 30, '2k': 45 } },
  'gpt-image':       { create: { '1k': 35, '2k': 55 }, edit: { '1k': 40, '2k': 60 } },
  'seedream-5.5':    { create: { '1k': 28, '2k': 44 }, edit: { '1k': 34, '2k': 50 } }
};

const DIMENSIONS = {
  '1k': { '1:1': '1024x1024', '9:16': '768x1344', '16:9': '1344x768', '4:5': '896x1120' },
  '2k': { '1:1': '2048x2048', '9:16': '1440x2560', '16:9': '2560x1440', '4:5': '1600x2000' }
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const {
      engine = 'nano-banana-2.1', // 'nano-banana-2.1' | 'gpt-image' | 'seedream-5.5'
      mode = 'create',            // 'create' | 'edit'
      resolution = '1k',          // '1k' | '2k'
      ratio = '1:1',
      prompt = '',
      transparent = false,        // Seedream 5.5 transparent PNG option
      lang = 'en',
      refImageBase64 = null
    } = req.body || {};

    const isPt = lang === 'pt';
    if (!prompt.trim()) return res.status(400).json({ error: isPt ? 'Prompt obrigatório.' : 'Prompt is required.' });
    if (mode === 'edit' && !refImageBase64) return res.status(400).json({ error: isPt ? 'Envie uma imagem para editar.' : 'Upload an image to edit.' });

    const cost = PRICING[engine]?.[mode]?.[resolution];
    if (!cost) return res.status(400).json({ error: isPt ? 'Configuração inválida.' : 'Invalid engine/resolution config.' });

    let newBalance = null;
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const token = (req.headers.authorization || '').replace('Bearer ', '').trim();
      if (!token) return res.status(401).json({ error: isPt ? 'Faça login para gerar imagens.' : 'Sign in to generate images.' });

      const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
      const { data: userRes, error: authErr } = await sb.auth.getUser(token);
      if (authErr || !userRes?.user) return res.status(401).json({ error: isPt ? 'Sessão inválida.' : 'Invalid session.' });

      const { data: bal, error: spendErr } = await sb.rpc('spend_points', {
        p_user_id: userRes.user.id,
        p_amount: cost,
        p_action: `${mode}_${engine}_${resolution}`,
        p_meta: { engine, mode, resolution, ratio, transparent: !!transparent, lang }
      });

      if (spendErr) {
        if (spendErr.message.includes('INSUFFICIENT_POINTS') || spendErr.message.includes('SALDO_INSUFICIENTE')) {
          return res.status(402).json({ error: isPt ? 'Pontos insuficientes. Recarregue um pacote Mizuki.' : 'Insufficient points. Top up a Mizuki pack.' });
        }
        return res.status(500).json({ error: spendErr.message });
      }
      newBalance = bal;
    }

    const apiKey = process.env.WAVESPEED_API_KEY;
    if (!apiKey) return res.status(503).json({ error: isPt ? 'WAVESPEED_API_KEY não configurada na Vercel.' : 'WAVESPEED_API_KEY not configured on Vercel.' });

    const modelMap = {
      'nano-banana-2.1': process.env.WAVESPEED_NANO_BANANA_MODEL || 'google/nano-banana-2.1',
      'gpt-image':       process.env.WAVESPEED_GPT_IMAGE_MODEL   || 'openai/gpt-image-2.6',
      'seedream-5.5':    process.env.WAVESPEED_SEEDREAM_MODEL    || 'bytedance/seedream-5.5'
    };

    const size = DIMENSIONS[resolution]?.[ratio] || '1024x1024';
    const endpoint = process.env.WAVESPEED_IMAGE_ENDPOINT || 'https://api.wavespeed.ai/api/v3/images/generations';

    const payload = {
      model: modelMap[engine],
      prompt: (engine === 'seedream-5.5' && transparent) ? `${prompt}, isolated on transparent background, clean alpha cutout` : prompt,
      size,
      resolution: resolution.toUpperCase(),
      aspect_ratio: ratio
    };
    if (engine === 'seedream-5.5' && transparent) {
      payload.background = 'transparent';
      payload.output_format = 'png';
    }
    if (mode === 'edit' && refImageBase64) payload.image = refImageBase64;

    const wsRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` },
      body: JSON.stringify(payload)
    });

    const data = await wsRes.json();
    if (!wsRes.ok) return res.status(wsRes.status).json({ error: data?.error?.message || 'WaveSpeed image API error.' });

    const imageUrl =
      data?.data?.[0]?.url ||
      (data?.data?.[0]?.b64_json ? `data:image/png;base64,${data.data[0].b64_json}` : null) ||
      data?.outputs?.[0] ||
      data?.output?.[0];

    if (!imageUrl) return res.status(500).json({ error: isPt ? 'A API não retornou uma imagem válida.' : 'API did not return a valid image URL.' });

    return res.status(200).json({ imageUrl, cost, newBalance, size });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Internal image error.' });
  }
}
