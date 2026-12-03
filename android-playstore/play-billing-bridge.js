/**
 * Vantivo AI — Bridge Unificado de Compras Google Play
 * Suporta:
 * 1) TWA (Trusted Web Activity via Bubblewrap) usando Digital Goods API + PaymentRequest
 * 2) Capacitor Android via plugin de In-App Purchases
 */
export async function isGooglePlayAvailable() {
  return typeof window !== 'undefined' && (
    'getDigitalGoodsService' in window ||
    Boolean(window.Capacitor?.isNativePlatform?.())
  );
}

export async function buyWithGooglePlay(playSku, supabaseAccessToken) {
  if ('getDigitalGoodsService' in window) {
    const service = await window.getDigitalGoodsService('https://play.google.com/billing');
    const details = await service.getDetails([playSku]);
    if (!details || !details.length) throw new Error('Produto não encontrado na Google Play Console.');

    const request = new PaymentRequest(
      [{ supportedMethods: 'https://play.google.com/billing', data: { sku: playSku } }],
      { total: { label: details[0].title, amount: details[0].price } }
    );
    const response = await request.show();
    const { purchaseToken } = response.details;

    // Envia para verificação no backend Vercel -> credita na Supabase
    const verifyRes = await fetch('/api/verify-play-purchase', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${supabaseAccessToken}`
      },
      body: JSON.stringify({ playSku, purchaseToken })
    });
    const verifyData = await verifyRes.json();
    if (!verifyRes.ok) {
      await response.complete('fail');
      throw new Error(verifyData.error || 'Falha ao validar compra.');
    }

    await service.consume(purchaseToken);
    await response.complete('success');
    return verifyData;
  }

  throw new Error('Abra o app pela Google Play Store para pagar com Google Play Billing, ou use PIX na versão Web.');
}
