import Stripe from 'stripe';
import { Resend } from 'resend';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const resend = new Resend(process.env.RESEND_API_KEY);

export const config = { runtime: 'edge' };

export default async function handler(req) {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const body = await req.text();
  const sig = req.headers.get('stripe-signature');

  let event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      sig,
      process.env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    console.error('Webhook signature failed:', err.message);
    return new Response('Invalid signature', { status: 400 });
  }

  // Solo procesar cuando el pago se complete
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    
    const customerEmail = session.customer_details?.email || 'No email';
    const amount = session.amount_total / 100;
    const currency = session.currency?.toUpperCase() || 'MXN';
    const sessionId = session.id;
    const date = new Date(session.created * 1000).toLocaleDateString('es-MX', {
      day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    // Enviar email de confirmación al cliente
    try {
      await resend.emails.send({
        from: 'CUUAPPS <onboarding@resend.dev>',
        to: [customerEmail],
        subject: '✅ Pago confirmado — CUUAPPS',
        html: `
          <div style="font-family:Arial,sans-serif;max-width:500px;margin:0 auto;">
            <h2 style="color:#1a1a3e;">¡Gracias por tu pago!</h2>
            <p>Tu transacción se completó exitosamente.</p>
            <table style="width:100%;border-collapse:collapse;margin:20px 0;">
              <tr><td style="padding:8px;border-bottom:1px solid #eee;"><strong>Monto</strong></td><td style="padding:8px;border-bottom:1px solid #eee;">$${amount} ${currency}</td></tr>
              <tr><td style="padding:8px;border-bottom:1px solid #eee;"><strong>Servicio</strong></td><td style="padding:8px;border-bottom:1px solid #eee;">CUUAPPS</td></tr>
              <tr><td style="padding:8px;border-bottom:1px solid #eee;"><strong>Fecha</strong></td><td style="padding:8px;border-bottom:1px solid #eee;">${date}</td></tr>
              <tr><td style="padding:8px;border-bottom:1px solid #eee;"><strong>Referencia</strong></td><td style="padding:8px;border-bottom:1px solid #eee;">${sessionId}</td></tr>
            </table>
            <p style="color:#666;font-size:12px;">CUUAPPS — Gracias por tu confianza</p>
          </div>
        `
      });
    } catch (e) {
      console.error('Email to customer failed:', e);
    }

    // Enviar notificación a mgomez33@gmail.com
    try {
      await resend.emails.send({
        from: 'CUUAPPS Notificaciones <onboarding@resend.dev>',
        to: ['mgomez33@gmail.com'],
        subject: `💰 Nuevo pago recibido — $${amount} ${currency}`,
        html: `
          <h2>Nuevo pago en CUUAPPS</h2>
          <table style="border-collapse:collapse;width:100%;max-width:400px;">
            <tr><td style="padding:8px;border:1px solid #eee;"><strong>Cliente</strong></td><td style="padding:8px;border:1px solid #eee;">${customerEmail}</td></tr>
            <tr><td style="padding:8px;border:1px solid #eee;"><strong>Monto</strong></td><td style="padding:8px;border:1px solid #eee;">$${amount} ${currency}</td></tr>
            <tr><td style="padding:8px;border:1px solid #eee;"><strong>Fecha</strong></td><td style="padding:8px;border:1px solid #eee;">${date}</td></tr>
            <tr><td style="padding:8px;border:1px solid #eee;"><strong>Session ID</strong></td><td style="padding:8px;border:1px solid #eee;">${sessionId}</td></tr>
          </table>
          <p><a href="https://dashboard.stripe.com/payments">Ver en Stripe Dashboard →</a></p>
        `
      });
    } catch (e) {
      console.error('Notification email failed:', e);
    }
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });
}
