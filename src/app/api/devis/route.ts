import { NextRequest, NextResponse } from 'next/server';
import nodemailer from 'nodemailer';
import { Buffer } from 'node:buffer';
import {
  COURIER_COMMUNES,
  COURIER_PROVINCES,
  requiresCourierCommune,
  type CourierCommune,
  type CourierProvince,
} from '@/components/ui/shared/courier-pricing';

const MAX_SOURCE_FILE_SIZE = 5 * 1024 * 1024;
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

type CourierItemLocation = {
  slug: string;
  label: string;
  province: CourierProvince;
  commune: CourierCommune | null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isCourierItemLocation = (value: unknown): value is CourierItemLocation => {
  if (!isRecord(value)) return false;
  const province = COURIER_PROVINCES.find((option) => option === value.province);
  const commune =
    value.commune === null
      ? null
      : COURIER_COMMUNES.find((option) => option === value.commune);

  return (
    typeof value.slug === 'string'
    && value.slug.trim() !== ''
    && typeof value.label === 'string'
    && value.label.trim() !== ''
    && province !== undefined
    && (
      requiresCourierCommune(value.slug, province)
        ? commune !== undefined
        : value.commune === null
    )
  );
};

const isValidDeliveryTimeRange = (
  startTime: unknown,
  endTime: unknown,
): boolean =>
  typeof startTime === 'string'
  && typeof endTime === 'string'
  && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(startTime)
  && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(endTime)
  && endTime > startTime;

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
  Antsiranana: 'Antsiranana',
  toliara: 'Toliara',
  other: 'Autre (hors Madagascar)',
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
      domiciliationDuration,
      captchaToken,
      courierCart,
      paymentMethod,
      paymentReference,
      courierItemLocations: rawCourierItemLocations,
      deliveryLatitude,
      deliveryLongitude,
      deliveryBuilding,
      deliveryLandmark,
      deliveryNickname,
      deliveryStartTime,
      deliveryEndTime,
      deliveryContactType,
      deliveryContactName,
      deliveryContactPhone,
      deliveryContactEmail,
      attachmentDetails: rawAttachmentDetails,
    } = body;

    const isCourierCart = courierCart === 'true';
    const requestTypes = typeof requestType === 'string'
      ? requestType.split(/\r?\n/).map(toSingleLine).filter(Boolean)
      : Array.isArray(requestType) && requestType.every((item) => typeof item === 'string')
        ? requestType.map((item) => toSingleLine(item)).filter(Boolean)
        : [];

    if (!nom || !phone || requestTypes.length === 0 || !origin) {
      return NextResponse.json({ error: 'Champs requis manquants.' }, { status: 400 });
    }

    const requiredCourierFields = [
      { label: 'nom', value: nom },
      { label: 'téléphone', value: phone },
      { label: 'WhatsApp', value: whatsapp },
      { label: 'email', value: email },
      { label: 'référence de paiement', value: paymentReference },
      { label: 'moyen de paiement', value: paymentMethod },
      { label: 'heure de début de livraison', value: deliveryStartTime },
      { label: 'heure de fin de livraison', value: deliveryEndTime },
      { label: 'nom du contact de livraison', value: deliveryContactName },
      { label: 'téléphone du contact de livraison', value: deliveryContactPhone },
      { label: 'email du contact de livraison', value: deliveryContactEmail },
    ] as const;
    const missingCourierFields = requiredCourierFields
      .filter(({ value }) => typeof value !== 'string' || !value.trim())
      .map(({ label }) => label);
    if (isCourierCart && missingCourierFields.length > 0) {
      return NextResponse.json(
        {
          error: `Tous les champs du panier coursier sont requis. Champs manquants : ${missingCourierFields.join(', ')}.`,
        },
        { status: 400 },
      );
    }

    const invalidDeliveryLocationDetails = [
      { label: 'bâtiment / maison', value: deliveryBuilding, maxLength: 120 },
      { label: 'point de repère', value: deliveryLandmark, maxLength: 200 },
      { label: 'surnom', value: deliveryNickname, maxLength: 80 },
    ].filter(
      ({ value, maxLength }) =>
        value !== undefined &&
        (typeof value !== 'string' || value.length > maxLength),
    );
    if (isCourierCart && invalidDeliveryLocationDetails.length > 0) {
      return NextResponse.json(
        { error: 'Les précisions du lieu de livraison sont invalides ou trop longues.' },
        { status: 400 },
      );
    }

    if (isCourierCart && !['mvola', 'orange-money'].includes(String(paymentMethod))) {
      return NextResponse.json({ error: 'Moyen de paiement invalide.' }, { status: 400 });
    }

    if (isCourierCart && (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) {
      return NextResponse.json({ error: 'Adresse email invalide.' }, { status: 400 });
    }

    if (
      isCourierCart
      && (
        typeof deliveryLatitude !== 'string'
        || typeof deliveryLongitude !== 'string'
        || !Number.isFinite(Number(deliveryLatitude))
        || !Number.isFinite(Number(deliveryLongitude))
        || Number(deliveryLatitude) < -90
        || Number(deliveryLatitude) > 90
        || Number(deliveryLongitude) < -180
        || Number(deliveryLongitude) > 180
      )
    ) {
      return NextResponse.json({ error: 'Lieu de livraison invalide.' }, { status: 400 });
    }

    if (
      isCourierCart
      && (
        !isValidDeliveryTimeRange(deliveryStartTime, deliveryEndTime)
        || !['self', 'other'].includes(String(deliveryContactType))
      )
    ) {
      return NextResponse.json({ error: 'Informations de livraison invalides.' }, { status: 400 });
    }

    if (
      isCourierCart
      && (
        typeof deliveryContactEmail !== 'string'
        || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(deliveryContactEmail.trim())
      )
    ) {
      return NextResponse.json({ error: 'Email du contact de livraison invalide.' }, { status: 400 });
    }

    let courierItemLocations: CourierItemLocation[] = [];
    if (isCourierCart) {
      let parsedLocations: unknown;
      try {
        parsedLocations = JSON.parse(String(rawCourierItemLocations ?? ''));
      } catch {
        return NextResponse.json({ error: 'Localisations des dossiers invalides.' }, { status: 400 });
      }

      if (
        !Array.isArray(parsedLocations)
        || parsedLocations.length === 0
        || !parsedLocations.every(isCourierItemLocation)
        || new Set(parsedLocations.map((location) => location.slug)).size !== parsedLocations.length
      ) {
        return NextResponse.json({ error: 'Chaque dossier doit avoir une province valide et les dossiers concernés une commune valide.' }, { status: 400 });
      }
      courierItemLocations = parsedLocations;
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
          { error: 'Les pièces jointes doivent être au format JPG, PNG ou PDF et ne pas dépasser 5 Mo chacune.' },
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
    });

    const originLabel = ORIGIN_LABELS[String(origin)];

    const requestLabel = requestTypes.join(', ');
    const subject = isCourierCart
      ? `Nouvelle demande coursier - ${requestLabel}`
      : `Nouvelle demande de devis - ${requestLabel} (${originLabel})`;

    const senderAddress = process.env.SMTP_FROM || 'devis@axcel.mg';
    const recipientAddress = process.env.DEVIS_TO || 'contact@axcel.mg';
    const copiedIn = process.env.DEVIS_CC?.split(',').map((item) => item.trim()).filter(Boolean) ?? ['crm@axcel.mg'];

    const hasMessage = typeof message === 'string' && message.trim() !== '';
    const safeMessage = hasMessage
      ? escapeHtml(message.trim().slice(0, 2000)).replace(/\r?\n/g, '<br />')
      : '';

    const safeAttachmentList = attachmentDetails.length > 0
      ? `<ul>${attachmentDetails.map((detail) => (
        `<li>${escapeHtml(toSingleLine(detail.itemLabel))} : ${escapeHtml(safeAttachmentFilename(detail.filename))}</li>`
      )).join('')}</ul>`
      : '<p>Aucune pièce jointe</p>';

    const safeCourierItemLocations = courierItemLocations.length > 0
      ? `<ul>${courierItemLocations.map((location) => (
        `<li><strong style="color: #ff6341;">${escapeHtml(toSingleLine(location.label))}</strong> — ${escapeHtml(PROVINCE_LABELS[location.province])}${location.commune ? ` — Commune : ${escapeHtml(location.commune)}` : ''}</li>`
      )).join('')}</ul>`
      : '';
    const safeRequestTypes = `<ul>${requestTypes.map((item) => (
      `<li>${escapeHtml(item)}</li>`
    )).join('')}</ul>`;
    const safeDomiciliationDuration =
      domiciliationDuration === '6' || domiciliationDuration === '12'
        ? domiciliationDuration
        : null;
    const safeCourierRequestTitle = courierItemLocations
      .map((location) => escapeHtml(toSingleLine(location.label)))
      .join(', ');

    const deliveryLatitudeNumber = Number(deliveryLatitude);
    const deliveryLongitudeNumber = Number(deliveryLongitude);
    const deliveryMapUrl = isCourierCart
      ? `https://www.google.com/maps/search/?api=1&query=${deliveryLatitudeNumber.toFixed(6)}%2C${deliveryLongitudeNumber.toFixed(6)}`
      : '';
    const safeDeliveryBuilding =
      typeof deliveryBuilding === 'string'
        ? escapeHtml(toSingleLine(deliveryBuilding))
        : '';
    const safeDeliveryLandmark =
      typeof deliveryLandmark === 'string'
        ? escapeHtml(toSingleLine(deliveryLandmark))
        : '';
    const safeDeliveryNickname =
      typeof deliveryNickname === 'string'
        ? escapeHtml(toSingleLine(deliveryNickname))
        : '';

    const html = `
      <div style="font-family: Arial, sans-serif; line-height: 1.7; color: #152039;">
        ${isCourierCart
          ? `<h2 style="margin-bottom: 12px; color: #ff6341;">${safeCourierRequestTitle}</h2>`
          : '<h2 style="margin-bottom: 12px;">Nouvelle demande de devis</h2>'}
        <p><strong>Nom :</strong> ${escapeHtml(nom)}</p>
        <p><strong>Téléphone :</strong> ${escapeHtml(phone)}</p>
        ${whatsapp ? `<p><strong>WhatsApp :</strong> ${escapeHtml(whatsapp)}</p>` : ''}
        ${email ? `<p><strong>Email :</strong> ${escapeHtml(email)}</p>` : ''}
        ${isCourierCart ? `<p><strong>Moyen de paiement :</strong> ${paymentMethod === 'mvola' ? 'MVola' : 'Orange Money'}</p><p><strong>Référence de paiement :</strong> ${escapeHtml(paymentReference)}</p>` : ''}
        ${isCourierCart ? `<h3>Localisation par dossier</h3>${safeCourierItemLocations}` : ''}
        ${isCourierCart ? '' : `<p><strong>Origine :</strong> ${escapeHtml(originLabel)}</p>`}
        <p><strong>Type de demande :</strong></p>${safeRequestTypes}
        ${isCourierCart ? '' : `<p><strong>Domicilier chez Axcel Company :</strong> ${domicilierAxcel ? `Oui${safeDomiciliationDuration ? ` (${safeDomiciliationDuration} mois)` : ''}` : 'Non'}</p>`}
        ${hasMessage || !isCourierCart
          ? `<p><strong>Message :</strong></p><p>${hasMessage ? safeMessage : 'Aucun message fourni'}</p>`
          : ''}
        ${isCourierCart ? `
          <h3>Livraison du dossier</h3>
          <p><strong>Lieu :</strong> <a href="${escapeHtml(deliveryMapUrl)}" target="_blank" rel="noopener noreferrer">Ouvrir la localisation sur Google Maps</a></p>
          ${safeDeliveryBuilding ? `<p><strong>Bâtiment / maison :</strong> ${safeDeliveryBuilding}</p>` : ''}
          ${safeDeliveryLandmark ? `<p><strong>Point de repère :</strong> ${safeDeliveryLandmark}</p>` : ''}
          ${safeDeliveryNickname ? `<p><strong>Surnom :</strong> ${safeDeliveryNickname}</p>` : ''}
          <p><strong>Préférence d'heure :</strong> de ${escapeHtml(deliveryStartTime)} à ${escapeHtml(deliveryEndTime)}</p>
          <p><strong>Contact à la livraison :</strong> ${deliveryContactType === 'self' ? 'Le client' : 'Une autre personne'}</p>
          <p><strong>Nom du contact :</strong> ${escapeHtml(deliveryContactName)}</p>
          <p><strong>Téléphone du contact :</strong> ${escapeHtml(deliveryContactPhone)}</p>
          <p><strong>Email du contact :</strong> ${escapeHtml(deliveryContactEmail)}</p>
        ` : ''}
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
