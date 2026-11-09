import { NextRequest, NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { Buffer } from 'node:buffer';
import { ANTANANARIVO_ARRONDISSEMENTS } from '@/components/ui/shared/courier-pricing';

const MAX_SOURCE_FILE_SIZE = 2 * 1024 * 1024;
const MAX_TOTAL_SOURCE_FILE_SIZE = 25 * 1024 * 1024;
const SOURCE_FILE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  pdf: 'application/pdf',
};

type AttachmentDetail = {
  itemLabel: string;
  filename: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const safeAttachmentFilename = (value: string): string => {
  const filename = value.split(/[\\/]/).pop()?.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return (filename || 'document').slice(0, 180);
};

const ORIGIN_LABELS: Record<string, string> = {
  malgache: 'Malgache',
  etranger: 'Étranger',
  'non-specifie': 'Non spécifiée',
};

const PROVINCE_LABELS: Record<string, string> = {
  antananarivo: 'Antananarivo',
  tamatave: 'Tamatave',
  fianarantsoa: 'Fianarantsoa',
  antsirabe: 'Antsirabe',
  mahajanga: 'Mahajanga',
  diego: 'Diego',
  toliara: 'Toliara',
};

const ARRONDISSEMENT_LABELS: Record<string, string> = {
  tana1: 'Tana 1',
  tana2: 'Tana 2',
  tana3: 'Tana 3',
  tana4: 'Tana 4',
  tana5: 'Tana 5',
  tana6: 'Tana 6',
};

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const toSingleLine = (value: unknown): string => String(value ?? '').replace(/[\r\n]+/g, ' ').trim();

export async function POST(request: NextRequest) {
  try {
    const isMultipart = request.headers.get('content-type')?.includes('multipart/form-data') ?? false;
    let body: Record<string, unknown>;
    const uploadedFiles: File[] = [];

    if (isMultipart) {
      const formData = await request.formData();
      body = {};
      for (const [key, value] of formData.entries()) {
        if (key === 'attachments') {
          if (value instanceof File) uploadedFiles.push(value);
        } else if (typeof value === 'string') {
          body[key] = value;
        }
      }
    } else {
      const jsonBody: unknown = await request.json();
      if (!isRecord(jsonBody)) {
        return NextResponse.json({ error: 'Corps de requête invalide.' }, { status: 400 });
      }
      body = jsonBody;
    }

    const {
      nom,
      phone,
      whatsapp,
      email,
      demande: requestType,
      message,
      origin,
      domicilierAxcel,
      captchaToken,
      courierCart,
      paymentReference,
      province,
      arrondissement,
      attachmentDetails: rawAttachmentDetails,
    } = body;

    const isCourierCart = courierCart === 'true';

    if (!nom || !phone || !requestType || !origin) {
      return NextResponse.json({ error: 'Champs requis manquants.' }, { status: 400 });
    }

    const requiredCourierFields = [nom, phone, whatsapp, email, paymentReference];
    if (isCourierCart && requiredCourierFields.some((value) => typeof value !== 'string' || !value.trim())) {
      return NextResponse.json({ error: 'Tous les champs du panier coursier sont requis.' }, { status: 400 });
    }

    if (isCourierCart && (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) {
      return NextResponse.json({ error: 'Adresse email invalide.' }, { status: 400 });
    }

    if (isCourierCart && (typeof province !== 'string' || !Object.hasOwn(PROVINCE_LABELS, province))) {
      return NextResponse.json({ error: 'Province invalide.' }, { status: 400 });
    }

    if (
      isCourierCart
      && (
        (province === 'antananarivo'
          && (typeof arrondissement !== 'string' || !ANTANANARIVO_ARRONDISSEMENTS.includes(
            arrondissement as (typeof ANTANANARIVO_ARRONDISSEMENTS)[number],
          )))
        || (province !== 'antananarivo' && arrondissement !== undefined && arrondissement !== '')
      )
    ) {
      return NextResponse.json({ error: 'Arrondissement invalide.' }, { status: 400 });
    }

    if (!Object.prototype.hasOwnProperty.call(ORIGIN_LABELS, String(origin))) {
      return NextResponse.json({ error: 'Origine invalide.' }, { status: 400 });
    }

    let attachmentDetails: AttachmentDetail[] = [];
    if (isCourierCart) {
      try {
        const parsedDetails: unknown = JSON.parse(String(rawAttachmentDetails ?? '[]'));
        if (
          !Array.isArray(parsedDetails)
          || !parsedDetails.every((detail) => isRecord(detail)
            && typeof detail.itemLabel === 'string'
            && typeof detail.filename === 'string')
          || parsedDetails.length !== uploadedFiles.length
        ) {
          return NextResponse.json({ error: 'Informations des pièces jointes invalides.' }, { status: 400 });
        }
        attachmentDetails = parsedDetails as AttachmentDetail[];
      } catch {
        return NextResponse.json({ error: 'Informations des pièces jointes invalides.' }, { status: 400 });
      }

      const invalidAttachment = uploadedFiles.some((file) => {
        const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
        const expectedType = SOURCE_FILE_TYPES[extension];
        return !expectedType
          || file.size > MAX_SOURCE_FILE_SIZE
          || (file.type !== '' && file.type !== expectedType);
      });
      if (invalidAttachment) {
        return NextResponse.json(
          { error: 'Les pièces jointes doivent être au format JPG, PNG ou PDF et ne pas dépasser 2 Mo chacune.' },
          { status: 400 },
        );
      }
      const totalAttachmentSize = uploadedFiles.reduce(
        (total, file) => total + file.size,
        0,
      );
      if (totalAttachmentSize > MAX_TOTAL_SOURCE_FILE_SIZE) {
        return NextResponse.json(
          { error: 'La taille totale des pièces jointes ne doit pas dépasser 25 Mo.' },
          { status: 413 },
        );
      }
    }

    if (!captchaToken) {
      return NextResponse.json({ error: 'Vérification captcha requise.' }, { status: 400 });
    }

    const verifyRes = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret: process.env.RECAPTCHA_SECRET_KEY ?? '',
        response: String(captchaToken),
      }).toString(),
    });

    const verifyData = await verifyRes.json();

    if (!verifyData.success) {
      console.error('recaptcha error:', verifyData);
      return NextResponse.json(
        { error: 'Vérification captcha échouée', codes: verifyData['error-codes'] },
        { status: 400 },
      );
    }

    const smtpHost = process.env.SMTP_HOST;
    const smtpPort = Number(process.env.SMTP_PORT || 465);
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;

    if (!smtpHost || !smtpUser || !smtpPass) {
      return NextResponse.json(
        {
          error:
            'Configuration SMTP incomplète. Vérifie SMTP_HOST, SMTP_USER et SMTP_PASS dans les variables d’environnement du serveur.',
        },
        { status: 500 },
      );
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
      tls: {
        rejectUnauthorized: false,
      },
    });

    const originLabel = ORIGIN_LABELS[String(origin)];

    const requestLabel = toSingleLine(requestType);
    const subject = `Nouvelle demande de devis - ${requestLabel} (${originLabel})`;

    const senderAddress = process.env.SMTP_FROM || 'devis@axcel.mg';
    const recipientAddress = process.env.DEVIS_TO || 'contact@axcel.mg';
    const copiedIn = process.env.DEVIS_CC?.split(',').map((item) => item.trim()).filter(Boolean) ?? ['crm@axcel.mg'];

    const safeMessage = message
      ? escapeHtml(String(message).slice(0, 2000)).replace(/\r?\n/g, '<br />')
      : 'Aucun message fourni';

    const safeAttachmentList = attachmentDetails.length > 0
      ? `<ul>${attachmentDetails.map((detail) => (
        `<li>${escapeHtml(toSingleLine(detail.itemLabel))} : ${escapeHtml(safeAttachmentFilename(detail.filename))}</li>`
      )).join('')}</ul>`
      : '<p>Aucune pièce jointe</p>';

    const html = `
      <div style="font-family: Arial, sans-serif; line-height: 1.7; color: #152039;">
        <h2 style="margin-bottom: 12px;">Nouvelle demande de devis</h2>
        <p><strong>Nom :</strong> ${escapeHtml(nom)}</p>
        <p><strong>Téléphone :</strong> ${escapeHtml(phone)}</p>
        ${whatsapp ? `<p><strong>WhatsApp :</strong> ${escapeHtml(whatsapp)}</p>` : ''}
        ${email ? `<p><strong>Email :</strong> ${escapeHtml(email)}</p>` : ''}
        ${isCourierCart ? `<p><strong>Référence de paiement :</strong> ${escapeHtml(paymentReference)}</p>` : ''}
        ${isCourierCart ? `<p><strong>Province :</strong> ${escapeHtml(PROVINCE_LABELS[String(province)])}</p>` : ''}
        ${isCourierCart && province === 'antananarivo' ? `<p><strong>Arrondissement :</strong> ${escapeHtml(ARRONDISSEMENT_LABELS[String(arrondissement)])}</p>` : ''}
        <p><strong>Origine :</strong> ${escapeHtml(originLabel)}</p>
        <p><strong>Type de demande :</strong> ${escapeHtml(requestLabel)}</p>
        <p><strong>Domicilier chez Axcel Company :</strong> ${domicilierAxcel ? 'Oui' : 'Non'}</p>
        <p><strong>Message :</strong></p>
        <p>${safeMessage}</p>
        ${isCourierCart ? `<p><strong>Documents sources :</strong></p>${safeAttachmentList}` : ''}
      </div>
    `;

    const attachments = await Promise.all(uploadedFiles.map(async (file, index) => {
      const details = attachmentDetails[index];
      const itemLabel = safeAttachmentFilename(toSingleLine(details.itemLabel)).slice(0, 80);
      return {
        filename: `${itemLabel} - ${safeAttachmentFilename(details.filename)}`,
        content: Buffer.from(await file.arrayBuffer()),
        contentType: SOURCE_FILE_TYPES[file.name.split('.').pop()?.toLowerCase() ?? ''],
      };
    }));

    await transporter.sendMail({
      from: `Axcel Company <${senderAddress}>`,
      to: recipientAddress,
      cc: copiedIn.length > 0 ? copiedIn : undefined,
      replyTo: email ? toSingleLine(email) : undefined,
      subject,
      html,
      attachments,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Erreur envoi devis:', error);

    return NextResponse.json(
      {
        error:
          'Impossible d’envoyer la demande de devis pour le moment. Vérifiez la configuration SMTP et les identifiants.',
      },
      { status: 500 },
    );
  }
}
