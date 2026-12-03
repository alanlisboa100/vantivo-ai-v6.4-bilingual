import { createClient } from '@supabase/supabase-js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const {
      message = '',
      history = [],
      mode = 'fast',          // 'fast' (1pt) | 'think' (3pts)
      persona = 'vantivo',
      lang = 'en',            // 'pt' | 'en'
      imageBase64 = null,     // +2 pts (Photo analysis)
      pdfText = null,         // +4 pts (Document reader: PDF/DOCX/TXT/CSV)
      pdfName = null,
      createPdf = false       // +4 pts (Generate downloadable PDF)
    } = req.body || {};

    const isPt = lang === 'pt';

    if (!message && !imageBase64 && !pdfText) {
      return res.status(400).json({ error: isPt ? 'Envie uma mensagem, foto ou documento.' : 'Send a message, photo, or document.' });
    }

    let cost = mode === 'think' ? 3 : 1;
    let actionType = mode === 'think' ? 'chat_think' : 'chat_fast';
    if (imageBase64) { cost += 2; actionType = 'chat_vision'; }
    if (pdfText)     { cost += 4; actionType = 'chat_doc_read'; }
    if (createPdf)   { cost += 4; actionType = 'chat_pdf_create'; }

    let newBalance = null;
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const token = (req.headers.authorization || '').replace('Bearer ', '').trim();
      if (!token) return res.status(401).json({ error: isPt ? 'Faça login para usar a IA.' : 'Sign in to use AI.' });

      const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
      const { data: userRes, error: authErr } = await sb.auth.getUser(token);
      if (authErr || !userRes?.user) return res.status(401).json({ error: isPt ? 'Sessão inválida.' : 'Invalid session.' });

      const { data: bal, error: spendErr } = await sb.rpc('spend_points', {
        p_user_id: userRes.user.id,
        p_amount: cost,
        p_action: actionType,
        p_meta: { mode, lang, has_image: !!imageBase64, has_doc: !!pdfText, create_pdf: !!createPdf }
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
    if (!apiKey) {
      return res.status(503).json({ error: isPt ? 'WAVESPEED_API_KEY não configurada na Vercel.' : 'WAVESPEED_API_KEY not configured on Vercel.' });
    }

    const systemPrompts = isPt ? {
      vantivo: 'Você é o ChatGPT Luna no app Vantivo AI. Responda em português do Brasil de forma clara, prática e direta para ajudar no dia a dia.',
      study:   'Você é um tutor didático no Vantivo AI. Explique passo a passo, resolva dúvidas de fotos e PDFs em português do Brasil.',
      dev:     'Você é um engenheiro full-stack sênior. Entregue código limpo e pronto para uso em português do Brasil.',
      creator: 'Você é um diretor criativo especialista em prompts 1K/2K para Nano Banana 2.1 e GPT Image.'
    } : {
      vantivo: 'You are ChatGPT Luna inside Vantivo AI. Reply in natural, clear, practical English to help with everyday tasks.',
      study:   'You are a clear tutor inside Vantivo AI. Explain step-by-step and answer questions from photos and PDFs in English.',
      dev:     'You are a senior full-stack engineer. Provide clean, production-ready code and concise explanations in English.',
      creator: 'You are a creative director specializing in 1K/2K image prompts for Nano Banana 2.1 and GPT Image.'
    };

    const sysText = (systemPrompts[persona] || systemPrompts.vantivo) +
      (mode === 'think'
        ? (isPt
            ? '
Modo Pensativo (Nível Alto): coloque seu raciocínio estruturado dentro de <thinking>...</thinking> e depois dê a resposta final clara.'
            : '
Deep Think Mode (High): place your structured reasoning inside <thinking>...</thinking> and then provide the clear final answer.')
        : (isPt ? '
Modo Rápido: responda com agilidade e precisão.' : '
Fast Mode: respond quickly and concisely.'));

    const messages = [{ role: 'system', content: sysText }];
    for (const h of history.slice(-8)) {
      messages.push({ role: h.role === 'user' ? 'user' : 'assistant', content: String(h.text || '') });
    }

    let finalUserText = message;
    if (pdfText) {
      finalUserText = isPt
        ? `[PDF ANEXADO: ${pdfName || 'documento.pdf'}]
Conteúdo extraído:
${String(pdfText).slice(0, 18000)}

Pedido do usuário: ${message || 'Resuma os pontos principais deste PDF.'}`
        : `[ATTACHED PDF: ${pdfName || 'document.pdf'}]
Extracted content:
${String(pdfText).slice(0, 18000)}

User request: ${message || 'Summarize the key points of this PDF clearly.'}`;
    }

    if (imageBase64) {
      messages.push({
        role: 'user',
        content: [
          { type: 'text', text: finalUserText || (isPt ? 'Analise esta foto em detalhes.' : 'Analyze this photo in detail.') },
          { type: 'image_url', image_url: { url: imageBase64 } }
        ]
      });
    } else {
      messages.push({ role: 'user', content: finalUserText });
    }

    const endpoint = process.env.WAVESPEED_CHAT_ENDPOINT || 'https://api.wavespeed.ai/api/v3/chat/completions';
    const wsRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: process.env.WAVESPEED_CHAT_MODEL || 'gpt-6-luna',
        messages,
        temperature: mode === 'think' ? 0.5 : 0.7
      })
    });

    const data = await wsRes.json();
    if (!wsRes.ok) {
      return res.status(wsRes.status).json({ error: data?.error?.message || 'WaveSpeed API error.' });
    }

    const rawReply = data?.choices?.[0]?.message?.content || (isPt ? 'Sem resposta do modelo.' : 'No response from model.');
    let thought = null;
    let reply = rawReply;
    const match = rawReply.match(/<(?:thinking|pensamento)>([\s\S]*?)<\/(?:thinking|pensamento)>/i);
    if (match) {
      thought = match[1].trim();
      reply = rawReply.replace(match[0], '').trim();
    }

    return res.status(200).json({ reply, thought, cost, newBalance });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Internal chat error.' });
  }
}
