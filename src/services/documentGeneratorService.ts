import QRCode from 'qrcode';
import {
  PSBConfig,
  SantriApplicant
} from '../types';

/**
 * Helper to trigger a browser file download from a Blob or Data URL.
 */
function triggerDownload(urlOrBlob: string | Blob, fileName: string) {
  const link = document.createElement('a');
  let objectUrl: string | null = null;

  if (typeof urlOrBlob === 'string') {
    link.href = urlOrBlob;
  } else {
    objectUrl = URL.createObjectURL(urlOrBlob);
    link.href = objectUrl;
  }

  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  if (objectUrl) {
    setTimeout(() => URL.revokeObjectURL(objectUrl!), 8000);
  }
}

/**
 * Safely loads an image without tainting the canvas.
 * Resolves to null if loading fails or CORS prevents canvas export.
 */
function loadSafeImage(src?: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      // Test whether drawing this image taints a 1x1 canvas
      try {
        const testCanvas = document.createElement('canvas');
        testCanvas.width = 2;
        testCanvas.height = 2;
        const testCtx = testCanvas.getContext('2d');
        if (testCtx) {
          testCtx.drawImage(img, 0, 0, 2, 2);
          testCanvas.toDataURL('image/jpeg');
        }
        resolve(img);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function generateQrImageElement(
  payload: string,
  sizePx = 180
): Promise<HTMLImageElement | null> {
  try {
    const dataUrl = await QRCode.toDataURL(payload, {
      width: sizePx,
      margin: 1,
      color: { dark: '#06301E', light: '#FFFFFF' },
      errorCorrectionLevel: 'M'
    });
    return await loadSafeImage(dataUrl);
  } catch {
    return null;
  }
}

/**
 * Draws the official Pondok Pesantren Trubus Iman crest emblem onto a canvas context.
 */
function drawInstitutionEmblem(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radius: number
) {
  ctx.save();

  // Outer green circle
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#0B4F32';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#C59B27';
  ctx.stroke();

  // Inner dashed gold ring
  ctx.beginPath();
  ctx.setLineDash([5, 3]);
  ctx.arc(centerX, centerY, radius * 0.84, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#E5C158';
  ctx.stroke();
  ctx.setLineDash([]);

  // Dome silhouette
  ctx.fillStyle = '#E5C158';
  ctx.beginPath();
  ctx.arc(centerX, centerY - radius * 0.05, radius * 0.36, Math.PI, 0, false);
  ctx.closePath();
  ctx.fill();

  // Top star / crescent dot
  ctx.beginPath();
  ctx.arc(centerX, centerY - radius * 0.52, radius * 0.08, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Open Qur'an book base
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(
    centerX - radius * 0.42,
    centerY + radius * 0.08,
    radius * 0.84,
    radius * 0.24
  );
  ctx.strokeStyle = '#0B4F32';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(centerX, centerY + radius * 0.08);
  ctx.lineTo(centerX, centerY + radius * 0.32);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws the Santri's Pas Foto (3x4 portrait) at the specified box.
 * Uses the uploaded photo if available, or renders an official Red/Blue background portrait.
 */
async function drawSantriPhotoBox(
  ctx: CanvasRenderingContext2D,
  applicant: SantriApplicant,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const fotoDoc = (applicant.documents || []).find((d) => d.docType === 'foto');
  const photoSrc = fotoDoc?.localDataUrl || fotoDoc?.driveWebViewLink;
  const loadedPhoto = await loadSafeImage(photoSrc);

  const isRedBg =
    fotoDoc?.label?.toLowerCase().includes('merah') ||
    applicant.level.toUpperCase().includes('SD');

  ctx.save();

  // Gold outer frame
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 3;
  ctx.strokeRect(x - 6, y - 6, w + 12, h + 12);

  // Background fill (Merah for SD, Biru for SMP/SMA)
  ctx.fillStyle = isRedBg ? '#C8102E' : '#0057B7';
  ctx.fillRect(x, y, w, h);

  if (loadedPhoto) {
    // Center-crop image into w x h
    const imgRatio = loadedPhoto.width / loadedPhoto.height;
    const boxRatio = w / h;
    let sx = 0;
    let sy = 0;
    let sw = loadedPhoto.width;
    let sh = loadedPhoto.height;

    if (imgRatio > boxRatio) {
      sw = loadedPhoto.height * boxRatio;
      sx = (loadedPhoto.width - sw) / 2;
    } else {
      sh = loadedPhoto.width / boxRatio;
      sy = (loadedPhoto.height - sh) / 2;
    }
    ctx.drawImage(loadedPhoto, sx, sy, sw, sh, x, y, w, h);
  } else {
    // Draw neat Muslim/Muslimah student silhouette with white shirt/hijab
    const cx = x + w / 2;
    // Shoulders (White shirt / hijab)
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx, y + h * 0.92, w * 0.42, Math.PI, Math.PI * 2);
    ctx.fill();

    // Head
    ctx.fillStyle = applicant.gender === 'Putri' ? '#FFFFFF' : '#F5D6B8';
    ctx.beginPath();
    ctx.arc(cx, y + h * 0.38, w * 0.22, 0, Math.PI * 2);
    ctx.fill();

    if (applicant.gender === 'Putri') {
      // Face inside white hijab
      ctx.fillStyle = '#F5D6B8';
      ctx.beginPath();
      ctx.arc(cx, y + h * 0.39, w * 0.15, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Peci / Songkok Hitam for Putra
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(cx - w * 0.21, y + h * 0.16, w * 0.42, h * 0.11);
    }

    // Bottom caption inside photo
    ctx.fillStyle = 'rgba(6, 48, 30, 0.88)';
    ctx.fillRect(x, y + h - 42, w, 42);
    ctx.fillStyle = '#E5C158';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAS FOTO RESMI 3x4', cx, y + h - 23);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '11px sans-serif';
    ctx.fillText(isRedBg ? 'Latar Merah' : 'Latar Biru', cx, y + h - 8);
  }

  ctx.strokeStyle = '#0B4F32';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

/**
 * Draws the official Pondok Pesantren Trubus Iman letterhead (Kop Surat) at the top of a canvas.
 */
async function drawOfficialLetterhead(
  ctx: CanvasRenderingContext2D,
  width: number,
  config?: PSBConfig
) {
  const instName = config?.institutionName || 'PONDOK PESANTREN TRUBUS IMAN';
  const instSubtitle =
    config?.institutionSubtitle || "Berfikir Modern, Berakhlak Al-Qur'an";
  const address =
    config?.contact?.address ||
    'Jl. Salak Pondoh, Blok C, Desa Padang Pengrapat, Kec. Tanah Grogot, Kab. Paser, Kalimantan Timur 76251';
  const emailPart = config?.contact?.email?.trim()
    ? `  |  Email: ${config.contact.email.trim()}`
    : '';
  const contactLine = `Telp/WA: ${config?.contact?.whatsapp || '081532920683'}${emailPart}  |  Website: ${config?.contact?.website || 'trubusiman.sch.id'}`;

  // Top dark green banner
  ctx.fillStyle = '#06301E';
  ctx.fillRect(0, 0, width, 185);

  // Gold accent bar
  ctx.fillStyle = '#C59B27';
  ctx.fillRect(0, 185, width, 10);

  // Load logo or fallback crest
  const logoImg = await loadSafeImage(
    config?.logoUrl ||
      'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png'
  );

  if (logoImg) {
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(115, 92, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#C59B27';
    ctx.stroke();
    ctx.drawImage(logoImg, 65, 42, 100, 100);
    ctx.restore();
  } else {
    drawInstitutionEmblem(ctx, 115, 92, 56);
  }

  // Header text
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#E5C158';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(
    `PANITIA PENDAFTARAN SANTRI - SANTRIWATI BARU (PSB) TAHUN AJARAN ${
      config?.academicYear || '2027–2028'
    }`,
    200,
    52
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(instName.toUpperCase(), 200, 94);

  ctx.fillStyle = '#E5C158';
  ctx.font = 'italic bold 19px sans-serif';
  ctx.fillText(`"${instSubtitle}"`, 200, 124);

  ctx.fillStyle = '#D1FAE5';
  ctx.font = '14px sans-serif';
  ctx.fillText(address, 200, 150);
  ctx.fillText(contactLine, 200, 171);
  ctx.restore();
}

/**
 * Helper to resolve a readable, clickable URL for each document on the form/PDF.
 */
function resolveDocumentClickableUrl(
  applicant: SantriApplicant,
  docLink?: string,
  docType?: string
): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://trubusiman.sch.id';

  if (docLink && docLink.startsWith('http')) {
    return docLink;
  }
  if (docLink && docLink.startsWith('/')) {
    return `${origin}${docLink}`;
  }
  return `${origin}/?psb=${encodeURIComponent(
    applicant.registrationNumber
  )}&doc=${encodeURIComponent(docType || 'berkas')}`;
}

export const PONDOK_ADM_BSI_BANK = 'Bank Syariah Indonesia (BSI)';
export const PONDOK_ADM_BSI_NUMBER = '7177124359';
export const PONDOK_ADM_BSI_HOLDER = 'Pondok Pesantren Trubus Iman';
export const PONDOK_ADM_FEE_TEXT = 'Rp 300.000,-';

/**
 * 1. FILE PERTAMA (JPEG): Formulir Resmi Pendaftaran Santri Baru disertai Foto Santri & Tautan Berkas
 */
export async function downloadRegistrationFormJpeg(
  applicant: SantriApplicant,
  config?: PSBConfig
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 1240;
  canvas.height = 1754; // High-res A4 proportion
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');

  // Background paper
  ctx.fillStyle = '#FCFBF7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Decorative border
  ctx.strokeStyle = '#0B4F32';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(32, 32, canvas.width - 64, canvas.height - 64);

  await drawOfficialLetterhead(ctx, canvas.width, config);

  // Document Title Banner
  ctx.fillStyle = '#0B4F32';
  ctx.fillRect(60, 222, canvas.width - 120, 62);
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 2;
  ctx.strokeRect(60, 222, canvas.width - 120, 62);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'FORMULIR RESMI PENDAFTARAN SANTRI - SANTRIWATI BARU',
    canvas.width / 2,
    253
  );
  ctx.fillStyle = '#E5C158';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(
    `NO. PENDAFTARAN: ${applicant.registrationNumber}  |  NO. URUT TES: ${
      applicant.examQueueNumber || 'MENUNGGU UPLOAD ADM. PSB 300'
    }  |  BSI-VA: ${applicant.bsiVaNumber || '900120270001'}`,
    canvas.width / 2,
    275
  );

  // Draw Pas Foto Santri on top-right
  await drawSantriPhotoBox(ctx, applicant, 930, 315, 235, 310);

  // Draw Biodata Section A & B on the left
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('A. DATA IDENTITAS CALON SANTRI - SANTRIWATI', 65, 330);
  ctx.fillStyle = '#C59B27';
  ctx.fillRect(65, 340, 825, 3);

  const hasTransferProof =
    Boolean(applicant.paymentProofUrl) ||
    (applicant.documents || []).some((d) => d.docType === 'bukti_transfer_adm');

  const biodataRows: Array<[string, string]> = [
    ['Nomor Pendaftaran Resmi', applicant.registrationNumber],
    [
      'Nomor Urut Tes / Ujian Masuk',
      applicant.examQueueNumber || 'Belum Ada (Upload Bukti Transfer adm. PSB 300)'
    ],
    ['Nama Lengkap Santri', applicant.fullName],
    ['NIK / NISN', `${applicant.nik} / ${applicant.nisn || '-'}`],
    ['Jenjang & Kategori', `${applicant.level} (${applicant.gender})`],
    ['Tempat, Tanggal Lahir', `${applicant.birthPlace || '-'}, ${applicant.birthDate || '-'}`],
    ['Asal Sekolah', applicant.previousSchool || '-'],
    ['Nama Orang Tua / Wali', applicant.parentName || '-'],
    ['Nomor WhatsApp Aktif', applicant.whatsapp || '-'],
    ['Alamat Lengkap Domisili', applicant.address || '-'],
    [
      '3. Upload adm. PSB 300 (BSI 7177124359)',
      applicant.isPaymentVerified || applicant.currentStage >= 4
        ? '✓ Terverifikasi Admin (4. Ujian Selesai)'
        : hasTransferProof
        ? '✓ Tahap 3 Selesai (Bukti Transfer Terunggah)'
        : 'Belum Upload Bukti Transfer'
    ],
    ['Nomor Rekening BSI-VA', applicant.bsiVaNumber || '900120270001']
  ];

  let startY = 378;
  biodataRows.forEach(([label, value], idx) => {
    const rowY = startY + idx * 46;
    const rowWidth = idx < 6 ? 825 : 1110;

    if (idx % 2 === 0) {
      ctx.fillStyle = '#F2EFE6';
      ctx.fillRect(65, rowY - 26, rowWidth, 40);
    }

    ctx.fillStyle = '#374151';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(label, 80, rowY);

    ctx.fillStyle = idx === 1 ? '#0B4F32' : '#111827';
    ctx.font = idx === 0 || idx === 1 || idx === 11 ? 'bold 17px monospace' : 'bold 16px sans-serif';
    ctx.fillText(`:  ${value}`.slice(0, 72), 345, rowY);
  });

  // Section C: Tautan / Link Berkas Persyaratan (Clickable URLs printed clearly)
  const docSectionY = 955;
  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(
    'B. DAFTAR BERKAS PERSYARATAN & TAUTAN ARSIP DIGITAL (SUPABASE)',
    65,
    docSectionY
  );
  ctx.fillStyle = '#C59B27';
  ctx.fillRect(65, docSectionY + 10, 1110, 3);

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#D6D3C9';
  ctx.lineWidth = 1.5;
  ctx.fillRect(65, docSectionY + 25, 1110, 390);
  ctx.strokeRect(65, docSectionY + 25, 1110, 390);

  // Table header
  ctx.fillStyle = '#0B4F32';
  ctx.fillRect(65, docSectionY + 25, 1110, 44);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('NO', 85, docSectionY + 53);
  ctx.fillText('JENIS BERKAS PERSYARATAN', 140, docSectionY + 53);
  ctx.fillText('STATUS', 490, docSectionY + 53);
  ctx.fillText('LINK / TAUTAN AKSES BERKAS RESMI', 610, docSectionY + 53);

  const docsToDisplay =
    applicant.documents && applicant.documents.length > 0
      ? applicant.documents
      : [
          {
            docType: 'foto',
            label: 'Pas Foto Santri (3x4)',
            fileName: 'Pas_Foto_Santri.jpg',
            fileSize: 0,
            mimeType: 'image/jpeg',
            uploadedAt: applicant.createdAt
          }
        ];

  docsToDisplay.slice(0, 6).forEach((doc, idx) => {
    const yPos = docSectionY + 105 + idx * 54;
    if (idx % 2 === 1) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(67, yPos - 30, 1106, 48);
    }

    ctx.fillStyle = '#111827';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(String(idx + 1), 88, yPos);
    ctx.fillText(doc.label.slice(0, 34), 140, yPos);

    // Status pill
    ctx.fillStyle = '#065F46';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('✓ TERUNGGAH', 490, yPos);

    // Clickable URL representation
    const clickableUrl = resolveDocumentClickableUrl(
      applicant,
      doc.driveWebViewLink,
      doc.docType
    );
    ctx.fillStyle = '#1D4ED8';
    ctx.font = '13px monospace';
    const displayUrl =
      clickableUrl.length > 56 ? clickableUrl.slice(0, 53) + '...' : clickableUrl;
    ctx.fillText(displayUrl, 610, yPos);

    // Underline the link so it looks unmistakably like an active hyperlink
    const textWidth = ctx.measureText(displayUrl).width;
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(610, yPos + 4);
    ctx.lineTo(610 + textWidth, yPos + 4);
    ctx.stroke();
  });

  // Portal Dossier Link row at bottom of box
  const dossierUrl = resolveDocumentClickableUrl(
    applicant,
    applicant.driveDossierLink,
    'dossier'
  );
  ctx.fillStyle = '#ECFDF5';
  ctx.fillRect(67, docSectionY + 365, 1106, 48);
  ctx.fillStyle = '#065F46';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('TAUTAN ARSIP FORMULIR LENGKAP:', 88, docSectionY + 394);
  ctx.fillStyle = '#1D4ED8';
  ctx.font = 'bold 14px monospace';
  ctx.fillText(dossierUrl.slice(0, 68), 380, docSectionY + 394);

  // Footer Signature & Verification Block
  const footerY = 1435;
  const witaNow = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(new Date());

  ctx.fillStyle = '#374151';
  ctx.font = '15px sans-serif';
  ctx.fillText(
    'Catatan: Transfer Adm. PSB Rp 300.000 ke Rekening BSI 7177124359 a.n. Pondok Pesantren Trubus Iman.',
    65,
    footerY
  );

  // Left signature box: Orang Tua / Wali Santri
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('Orang Tua / Wali Santri,', 110, footerY + 55);
  ctx.fillText(`( ${applicant.parentName || '______________________'} )`, 110, footerY + 175);

  // Right signature box: Panitia PSB
  ctx.fillText(`Paser, ${witaNow} WITA`, 830, footerY + 30);
  ctx.fillText('Panitia PSB Pondok Pesantren Trubus Iman,', 830, footerY + 55);

  // Official Green Stamp
  ctx.save();
  ctx.strokeStyle = 'rgba(11, 79, 50, 0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(890, footerY + 115, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(11, 79, 50, 0.75)';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PANITIA PSB', 890, footerY + 110);
  ctx.fillText('TRUBUS IMAN', 890, footerY + 126);
  ctx.restore();

  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('( Ust. Ketua Panitia PSB, Lc., M.Pd. )', 830, footerY + 175);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const safeName = applicant.fullName.replace(/[^a-zA-Z0-9_-]/g, '_');
  triggerDownload(
    dataUrl,
    `Formulir_Resmi_PSB_${applicant.registrationNumber}_${safeName}.jpg`
  );
  return dataUrl;
}

/**
 * 2. FILE KEDUA (JPEG): Kartu Tes Masuk / Kartu Peserta Ujian Seleksi PSB disertai Foto Santri & Nomor Urut Tes
 */
export async function downloadEntranceTestCardJpeg(
  applicant: SantriApplicant,
  config?: PSBConfig
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 1240;
  canvas.height = 880;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');

  // Card Background
  ctx.fillStyle = '#FCFBF7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Outer Frame
  ctx.strokeStyle = '#0B4F32';
  ctx.lineWidth = 5;
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, canvas.width - 56, canvas.height - 56);

  await drawOfficialLetterhead(ctx, canvas.width, config);

  // Title Bar
  ctx.fillStyle = '#C59B27';
  ctx.fillRect(55, 215, canvas.width - 110, 56);
  ctx.fillStyle = '#06301E';
  ctx.font = 'bold 25px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `KARTU TES MASUK / PESERTA UJIAN SELEKSI PSB ${config?.academicYear || '2027–2028'}`,
    canvas.width / 2,
    252
  );

  // Left: Pas Foto Santri (3x4)
  await drawSantriPhotoBox(ctx, applicant, 70, 305, 240, 320);

  // Below photo: Nomor Urut Tes / Ujian Masuk Box
  ctx.fillStyle = '#0B4F32';
  ctx.fillRect(64, 645, 252, 85);
  ctx.fillStyle = '#E5C158';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NOMOR URUT TES / UJIAN MASUK', 190, 668);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 22px monospace';
  ctx.fillText(applicant.examQueueNumber || 'MENUNGGU ADM. 300', 190, 696);
  ctx.fillStyle = '#D1FAE5';
  ctx.font = 'bold 12px monospace';
  ctx.fillText(`No. PSB: ${applicant.registrationNumber}`, 190, 718);

  // Right: Participant Details & Exam Schedule
  ctx.textAlign = 'left';
  const infoX = 355;
  const roomText = applicant.interview?.room
    ? `${applicant.interview.room}${applicant.interview.sessionTime ? ` · ${applicant.interview.sessionTime}` : ''}`
    : 'Akan dijadwalkan Panitia (27 Maret 2027)';

  const rows: Array<[string, string]> = [
    ['Nomor Urut Tes Masuk', applicant.examQueueNumber || 'Menunggu Upload Bukti Adm. PSB 300'],
    ['Nomor Pendaftaran PSB', applicant.registrationNumber],
    ['Nama Lengkap Peserta', applicant.fullName],
    ['NIK / NISN', `${applicant.nik} / ${applicant.nisn || '-'}`],
    ['Jenjang & Kategori', `${applicant.level} (${applicant.gender})`],
    ['Asal Sekolah', applicant.previousSchool || '-'],
    ['Ruang & Sesi Tes', roomText],
    [
      '3. Upload adm. PSB 300 (BSI)',
      applicant.isPaymentVerified || applicant.currentStage >= 4
        ? '✓ Terverifikasi Admin (4. Ujian)'
        : applicant.examQueueNumber
        ? '✓ Tahap 3 Selesai (Bukti Terunggah)'
        : 'Belum Upload Bukti Transfer'
    ]
  ];

  rows.forEach(([label, val], idx) => {
    const y = 318 + idx * 36;
    if (idx % 2 === 0) {
      ctx.fillStyle = '#F2EFE6';
      ctx.fillRect(infoX, y - 24, 825, 32);
    }
    ctx.fillStyle = '#374151';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(label, infoX + 14, y);

    ctx.fillStyle = '#06301E';
    ctx.font = idx === 0 || idx === 1 ? 'bold 17px monospace' : 'bold 15px sans-serif';
    ctx.fillText(`:  ${val}`.slice(0, 56), infoX + 250, y);
  });

  // Exam Schedule & Materials Box
  const schedY = 620;
  ctx.fillStyle = '#ECFDF5';
  ctx.strokeStyle = '#0B4F32';
  ctx.lineWidth = 2;
  ctx.fillRect(infoX, schedY, 520, 190);
  ctx.strokeRect(infoX, schedY, 520, 190);

  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('JADWAL & MATERI TES SELEKSI MASUK:', infoX + 18, schedY + 32);

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('• Jadwal Seleksi: 27 Maret 2027 (Sosialisasi Wali & Wawancara Santri)', infoX + 18, schedY + 64);
  ctx.fillText('• Lokasi Ujian  : Kampus Pondok Pesantren Trubus Iman, Kab. Paser', infoX + 18, schedY + 92);
  ctx.fillText('• Materi Ujian  : 1. Tes Baca & Tahfizh Al-Qur’an', infoX + 18, schedY + 120);
  ctx.fillText('                  2. Tes Akademik Dasar & Psikotes', infoX + 18, schedY + 144);
  ctx.fillText('                  3. Wawancara Calon Santri & Wali Santri', infoX + 18, schedY + 168);

  // QR Verification + Examiner Stamp Box
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 2;
  ctx.fillRect(895, schedY, 285, 190);
  ctx.strokeRect(895, schedY, 285, 190);

  ctx.fillStyle = '#06301E';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('QR ABSENSI & LEGALISASI PANITIA', 1037, schedY + 24);

  const testQrPayload = `PSBQR|TEST|${applicant.registrationNumber}|${applicant.examQueueNumber || 'PENDING'}|${(applicant.nik || '').slice(-4)}`;
  const qrImg = await generateQrImageElement(testQrPayload, 160);
  if (qrImg) {
    ctx.drawImage(qrImg, 912, schedY + 38, 118, 118);
    ctx.strokeStyle = '#E5E7EB';
    ctx.lineWidth = 1;
    ctx.strokeRect(912, schedY + 38, 118, 118);
  }

  // Stamp circle on right side of QR
  ctx.strokeStyle = 'rgba(11, 79, 50, 0.8)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(1108, schedY + 96, 38, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(11, 79, 50, 0.8)';
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText('TERVERIFIKASI', 1108, schedY + 93);
  ctx.fillText('PANITIA PSB', 1108, schedY + 107);

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 12px monospace';
  ctx.fillText(applicant.registrationNumber, 1037, schedY + 176);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const safeName = applicant.fullName.replace(/[^a-zA-Z0-9_-]/g, '_');
  triggerDownload(
    dataUrl,
    `Kartu_Tes_Masuk_PSB_${applicant.registrationNumber}_${safeName}.jpg`
  );
  return dataUrl;
}

/**
 * Downloads BOTH JPEG files sequentially:
 * 1) Formulir Resmi Pendaftaran + Foto Santri + Tautan Berkas
 * 2) Kartu Tes Masuk + Foto Santri
 */
export async function downloadBothRegistrationJpegs(
  applicant: SantriApplicant,
  config?: PSBConfig
): Promise<{ formJpegUrl: string; testCardJpegUrl: string }> {
  const formJpegUrl = await downloadRegistrationFormJpeg(applicant, config);
  await new Promise((r) => setTimeout(r, 450));
  const testCardJpegUrl = await downloadEntranceTestCardJpeg(applicant, config);
  return { formJpegUrl, testCardJpegUrl };
}

/**
 * Encapsulates one or more JPEG Data URLs into a real multi-page PDF 1.4 binary Blob.
 */
function buildMultiPagePdfBlobFromJpegs(
  pages: Array<{ jpegDataUrl: string; width: number; height: number }>,
  orientation: 'portrait' | 'landscape' = 'portrait'
): Blob {
  const pageW = orientation === 'landscape' ? 841.89 : 595.28;
  const pageH = orientation === 'landscape' ? 595.28 : 841.89;

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let currentOffset = 0;

  const pushText = (str: string) => {
    const bytes = encoder.encode(str);
    chunks.push(bytes);
    currentOffset += bytes.length;
  };

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    currentOffset += bytes.length;
  };

  const markObj = (objNum: number) => {
    offsets[objNum] = currentOffset;
  };

  const decodedPages = pages.map((p) => {
    const base64Data = p.jpegDataUrl.split(',')[1] || '';
    const binaryStr = atob(base64Data);
    const imgBytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      imgBytes[i] = binaryStr.charCodeAt(i);
    }
    return { imgBytes, width: p.width, height: p.height };
  });

  // PDF Header
  pushText('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // Object 1: Catalog
  markObj(1);
  pushText('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Page objects start at 3, 3 obj per page: Page (3+3i), Image (4+3i), Content (5+3i)
  const pageObjRefs = decodedPages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  markObj(2);
  pushText(`2 0 obj\n<< /Type /Pages /Kids [${pageObjRefs}] /Count ${decodedPages.length} >>\nendobj\n`);

  decodedPages.forEach((p, idx) => {
    const pageObj = 3 + idx * 3;
    const imgObj = pageObj + 1;
    const contentObj = pageObj + 2;

    markObj(pageObj);
    pushText(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(
        2
      )} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );

    markObj(imgObj);
    pushText(
      `${imgObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.imgBytes.length} >>\nstream\n`
    );
    pushBytes(p.imgBytes);
    pushText('\nendstream\nendobj\n');

    const contentStream = `q\n${pageW.toFixed(2)} 0 0 ${pageH.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
    markObj(contentObj);
    pushText(
      `${contentObj} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`
    );
  });

  const totalObjects = 2 + decodedPages.length * 3;
  const xrefOffset = currentOffset;
  pushText(`xref\n0 ${totalObjects + 1}\n0000000000 65535 f \n`);
  for (let i = 1; i <= totalObjects; i++) {
    const padOffset = String(offsets[i] || 0).padStart(10, '0');
    pushText(`${padOffset} 00000 n \n`);
  }

  pushText(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

function buildPdfBlobFromJpegDataUrl(
  jpegDataUrl: string,
  imgWidth: number,
  imgHeight: number
): Blob {
  return buildMultiPagePdfBlobFromJpegs([{ jpegDataUrl, width: imgWidth, height: imgHeight }], 'portrait');
}

/**
 * 3. TOMBOL "PDF": Mengunduh file PDF Surat Kelulusan Resmi disertai data santri, foto, & Rekening BSI-VA
 */
export async function downloadGraduationLetterPdf(
  applicant: SantriApplicant,
  config?: PSBConfig
): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');

  // Paper Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Official Gold & Green Page Border
  ctx.strokeStyle = '#0B4F32';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(32, 32, canvas.width - 64, canvas.height - 64);

  await drawOfficialLetterhead(ctx, canvas.width, config);

  // Title & Letter Number
  ctx.textAlign = 'center';
  ctx.fillStyle = '#06301E';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(
    'SURAT KEPUTUSAN KELULUSAN SELEKSI PSB',
    canvas.width / 2,
    248
  );
  ctx.fillStyle = '#C59B27';
  ctx.fillRect(340, 258, canvas.width - 680, 3);

  ctx.fillStyle = '#374151';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(
    `Nomor: ${applicant.registrationNumber}/SK-PSB/TI/XII/2026`,
    canvas.width / 2,
    284
  );

  // Arabic Basmalah
  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 24px serif';
  ctx.fillText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', canvas.width / 2, 326);

  // Intro Paragraph
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1F2937';
  ctx.font = '17px sans-serif';
  ctx.fillText(
    `Berdasarkan hasil verifikasi berkas, ujian seleksi akademik, tes baca & tahfizh Al-Qur'an, serta`,
    75,
    370
  );
  ctx.fillText(
    `wawancara calon santri pada Panitia Pendaftaran Santri - Santriwati Baru (PSB) ${
      config?.institutionName || 'Pondok Pesantren Trubus Iman'
    }`,
    75,
    396
  );
  ctx.fillText(
    `Tahun Ajaran ${config?.academicYear || '2027–2028'}, dengan ini menerangkan bahwa:`,
    75,
    422
  );

  // Pas Foto Santri on Right
  await drawSantriPhotoBox(ctx, applicant, 915, 455, 235, 310);

  // Santri Data Rows on Left
  const dataRows: Array<[string, string]> = [
    ['Nomor Pendaftaran', applicant.registrationNumber],
    ['Nama Lengkap Santri', applicant.fullName],
    ['NIK / NISN', `${applicant.nik} / ${applicant.nisn || '-'}`],
    ['Tempat, Tanggal Lahir', `${applicant.birthPlace || '-'}, ${applicant.birthDate || '-'}`],
    ['Jenjang & Kategori', `${applicant.level} (${applicant.gender})`],
    ['Asal Sekolah', applicant.previousSchool || '-'],
    ['Nama Orang Tua / Wali', applicant.parentName || '-'],
    ['Nomor WhatsApp Wali', applicant.whatsapp || '-'],
    [
      'Nilai Akhir Ujian Seleksi',
      applicant.examScore !== undefined ? `${applicant.examScore} / 100` : 'Terverifikasi'
    ],
    ['Nomor Rekening BSI-VA', applicant.bsiVaNumber || '900120270001']
  ];

  dataRows.forEach(([label, val], idx) => {
    const y = 478 + idx * 44;
    const rowW = idx < 7 ? 805 : 1080;
    if (idx % 2 === 0) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(75, y - 26, rowW, 38);
    }
    ctx.fillStyle = '#374151';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(label, 90, y);

    ctx.fillStyle = '#06301E';
    ctx.font = idx === 0 || idx === 9 ? 'bold 18px monospace' : 'bold 17px sans-serif';
    ctx.fillText(`:  ${val}`.slice(0, 62), 335, y);
  });

  // Graduation Status Decision Box
  const statusY = 945;
  const isLulus = applicant.graduationStatus === 'Lulus Seleksi';
  const isTidakLulus = applicant.graduationStatus === 'Tidak Lulus';

  ctx.fillStyle = isLulus ? '#ECFDF5' : isTidakLulus ? '#FEF2F2' : '#FFFBEB';
  ctx.strokeStyle = isLulus ? '#0B4F32' : isTidakLulus ? '#DC2626' : '#C59B27';
  ctx.lineWidth = 3;
  ctx.fillRect(75, statusY, 1090, 125);
  ctx.strokeRect(75, statusY, 1090, 125);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#374151';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('DINYATAKAN:', canvas.width / 2, statusY + 36);

  ctx.fillStyle = isLulus ? '#0B4F32' : isTidakLulus ? '#DC2626' : '#B45309';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(applicant.graduationStatus.toUpperCase(), canvas.width / 2, statusY + 80);

  ctx.fillStyle = '#4B5563';
  ctx.font = '15px sans-serif';
  ctx.fillText(
    `Sebagai Santri - Santriwati Baru ${
      config?.institutionName || 'Pondok Pesantren Trubus Iman'
    } Tahun Ajaran ${config?.academicYear || '2027–2028'}`,
    canvas.width / 2,
    statusY + 108
  );

  // BSI-VA Payment & Re-registration Instruction Box
  const bsiY = 1100;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F6F5F0';
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 2;
  ctx.fillRect(75, bsiY, 1090, 185);
  ctx.strokeRect(75, bsiY, 1090, 185);

  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText(
    'INFORMASI DAFTAR ULANG & PEMBAYARAN REKENING BSI VIRTUAL ACCOUNT (BSI-VA)',
    98,
    bsiY + 38
  );

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(
    `• Bank Tujuan             : Bank Syariah Indonesia (BSI) - Virtual Account`,
    98,
    bsiY + 75
  );
  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(
    `• Nomor Rekening BSI-VA   : ${applicant.bsiVaNumber || '900120270001'}  (a.n. ${applicant.fullName})`,
    98,
    bsiY + 110
  );
  ctx.fillStyle = '#374151';
  ctx.font = '15px sans-serif';
  ctx.fillText(
    '• Harap melakukan daftar ulang dan konfirmasi bukti pembayaran melalui WhatsApp Resmi Panitia PSB',
    98,
    bsiY + 144
  );
  ctx.fillText(
    `  di nomor ${config?.contact?.whatsapp || '081532920683'} dengan menyertakan Surat Keputusan Kelulusan ini.`,
    98,
    bsiY + 168
  );

  // Closing & Signature
  const signY = 1350;
  const witaDate = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(new Date());

  ctx.fillStyle = '#1F2937';
  ctx.font = '16px sans-serif';
  ctx.fillText(
    'Demikian Surat Keputusan Kelulusan ini diterbitkan untuk dapat dipergunakan sebagaimana mestinya.',
    75,
    signY
  );

  // QR Verification Box (Bottom-Left)
  const gradQrPayload = `PSBQR|GRAD|${applicant.registrationNumber}|${applicant.graduationStatus}|${applicant.bsiVaNumber || ''}`;
  const gradQrImg = await generateQrImageElement(gradQrPayload, 160);
  ctx.fillStyle = '#F8FAFC';
  ctx.strokeStyle = '#D1D5DB';
  ctx.lineWidth = 1.5;
  ctx.fillRect(75, signY + 42, 460, 175);
  ctx.strokeRect(75, signY + 42, 460, 175);
  if (gradQrImg) {
    ctx.drawImage(gradQrImg, 92, signY + 60, 138, 138);
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#06301E';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('VERIFIKASI KEASLIAN SURAT (QR)', 248, signY + 78);
  ctx.fillStyle = '#374151';
  ctx.font = '13px sans-serif';
  ctx.fillText('Pindai QR ini melalui Panel Panitia', 248, signY + 106);
  ctx.fillText('PSB Trubus Iman untuk memastikan', 248, signY + 128);
  ctx.fillText('keaslian SK & status daftar ulang.', 248, signY + 150);
  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`ID: ${applicant.registrationNumber}`, 248, signY + 184);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#1F2937';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(`Ditetapkan di : Tanah Grogot, Kab. Paser`, 780, signY + 55);
  ctx.fillText(`Pada Tanggal  : ${witaDate} WITA`, 780, signY + 82);
  ctx.fillText('Ketua Panitia PSB Pondok Pesantren Trubus Iman,', 780, signY + 115);

  // Official Stamp
  ctx.save();
  ctx.strokeStyle = 'rgba(11, 79, 50, 0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(850, signY + 185, 50, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(11, 79, 50, 0.8)';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PANITIA PSB', 850, signY + 180);
  ctx.fillText('TRUBUS IMAN', 850, signY + 198);
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#06301E';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('( Ust. Ketua Panitia PSB, Lc., M.Pd. )', 780, signY + 255);

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const pdfBlob = buildPdfBlobFromJpegDataUrl(jpegDataUrl, canvas.width, canvas.height);
  const safeName = applicant.fullName.replace(/[^a-zA-Z0-9_-]/g, '_');
  triggerDownload(
    pdfBlob,
    `Surat_Kelulusan_Resmi_${applicant.registrationNumber}_${safeName}.pdf`
  );
}

/**
 * 4. TOMBOL "WA": Membuat URL WhatsApp berisi informasi resmi data kelulusan santri & Rekening BSI-VA
 */
export function buildGraduationWhatsAppUrl(
  applicant: SantriApplicant,
  config?: PSBConfig
): string {
  const rawPhone = (applicant.whatsapp || config?.contact?.whatsapp || '').replace(/\D/g, '');
  const formattedPhone = rawPhone.startsWith('0')
    ? `62${rawPhone.slice(1)}`
    : rawPhone.startsWith('62')
    ? rawPhone
    : rawPhone
    ? `62${rawPhone}`
    : '';

  const instName = config?.institutionName || 'Pondok Pesantren Trubus Iman';
  const acadYear = config?.academicYear || '2027–2028';
  const bsiVa = applicant.bsiVaNumber || '900120270001';
  const scoreText =
    applicant.examScore !== undefined ? `${applicant.examScore} / 100` : 'Terverifikasi';

  const message = [
    `*PENGUMUMAN RESMI HASIL SELEKSI PSB*`,
    `*${instName.toUpperCase()}*`,
    `_Tahun Ajaran ${acadYear}_`,
    ``,
    `Assalamu'alaikum Warahmatullahi Wabarakatuh,`,
    `Yth. Bapak/Ibu *${applicant.parentName || 'Wali Santri'}*,`,
    ``,
    `Berikut kami sampaikan informasi resmi hasil seleksi Pendaftaran Santri - Santriwati Baru (PSB):`,
    `• *No. Pendaftaran* : ${applicant.registrationNumber}`,
    `• *Nama Lengkap* : ${applicant.fullName}`,
    `• *NIK / NISN* : ${applicant.nik} / ${applicant.nisn || '-'}`,
    `• *Jenjang* : ${applicant.level} (${applicant.gender})`,
    `• *Nilai Ujian* : ${scoreText}`,
    `• *Status Kelulusan* : *${applicant.graduationStatus.toUpperCase()}*`,
    ``,
    `*INFORMASI PEMBAYARAN & DAFTAR ULANG:*`,
    `• *Rekening BSI-VA* : *${bsiVa}*`,
    `• *Atas Nama* : ${applicant.fullName}`,
    ``,
    `Silakan mengunduh Surat Keputusan Kelulusan Resmi (PDF) atau menghubungi Panitia PSB untuk konfirmasi daftar ulang.`,
    `Wassalamu'alaikum Warahmatullahi Wabarakatuh.`
  ].join('\n');

  return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`;
}

function escapeXmlCell(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * 5. EKSPOR MASSAL EXCEL (.xls SpreadsheetML XML) - Preserves leading zeros on NIK, NISN, WA, and BSI-VA
 */
export function downloadBulkApplicantsExcel(
  applicants: SantriApplicant[],
  config?: PSBConfig
): void {
  const stageLabels: Record<number, string> = {
    1: '1. Data Masuk',
    2: '2. Verifikasi',
    3: '3. Upload adm. PSB 300',
    4: '4. Ujian',
    5: '5. Penilaian',
    6: '6. Pengumuman'
  };

  const headers = [
    'No',
    'No. Pendaftaran',
    'No. Urut Tes',
    'Nama Lengkap Santri',
    'NIK',
    'NISN',
    'L/P',
    'Jenjang',
    'Tempat, Tgl Lahir',
    'Asal Sekolah',
    'Nama Orang Tua / Wali',
    'WhatsApp Aktif',
    'Rekening BSI-VA',
    'Tahap Seleksi',
    'Verifikasi Berkas',
    'Adm. PSB 300',
    'Nilai Ujian',
    'Status Kelulusan',
    'Status Kirim WA'
  ];

  const rowsXml = applicants
    .map((a, idx) => {
      const hasAdm =
        Boolean(a.paymentProofUrl) ||
        (a.documents || []).some((d) => d.docType === 'bukti_transfer_adm');
      const admText = a.isPaymentVerified
        ? 'Terverifikasi Admin'
        : hasAdm
        ? 'Sudah Upload'
        : 'Belum Upload';
      const cells = [
        String(idx + 1),
        a.registrationNumber,
        a.examQueueNumber || '-',
        a.fullName,
        a.nik || '-',
        a.nisn || '-',
        a.gender,
        a.level,
        `${a.birthPlace || '-'}, ${a.birthDate || '-'}`,
        a.previousSchool || '-',
        a.parentName || '-',
        a.whatsapp || '-',
        a.bsiVaNumber || '-',
        stageLabels[a.currentStage] || String(a.currentStage),
        a.verificationStatus,
        admText,
        a.examScore !== undefined ? String(a.examScore) : '-',
        a.graduationStatus,
        a.waSentStatus || 'Belum Dikirim'
      ];
      return `<Row ss:Height="22">${cells
        .map(
          (cell, cIdx) =>
            `<Cell ss:StyleID="${cIdx === 0 ? 'CenterCell' : 'BodyCell'}"><Data ss:Type="String">${escapeXmlCell(
              cell
            )}</Data></Cell>`
        )
        .join('')}</Row>`;
    })
    .join('\n');

  const instName = config?.institutionName || 'Pondok Pesantren Trubus Iman';
  const acadYear = config?.academicYear || '2027–2028';
  const generatedWita = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    dateStyle: 'long',
    timeStyle: 'short'
  }).format(new Date());

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="TitleStyle">
      <Font ss:Bold="1" ss:Size="13" ss:Color="#06301E"/>
    </Style>
    <Style ss:ID="SubStyle">
      <Font ss:Italic="1" ss:Size="10" ss:Color="#374151"/>
    </Style>
    <Style ss:ID="HeaderStyle">
      <Font ss:Bold="1" ss:Size="10" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#0B4F32" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
    </Style>
    <Style ss:ID="BodyCell">
      <Font ss:Size="10"/>
      <Alignment ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E7EB"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E7EB"/>
      </Borders>
    </Style>
    <Style ss:ID="CenterCell">
      <Font ss:Size="10"/>
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E7EB"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E5E7EB"/>
      </Borders>
    </Style>
  </Styles>
  <Worksheet ss:Name="Data_PSB_Santri">
    <Table>
      <Column ss:Width="32"/>
      <Column ss:Width="120"/>
      <Column ss:Width="95"/>
      <Column ss:Width="175"/>
      <Column ss:Width="125"/>
      <Column ss:Width="90"/>
      <Column ss:Width="55"/>
      <Column ss:Width="85"/>
      <Column ss:Width="140"/>
      <Column ss:Width="145"/>
      <Column ss:Width="145"/>
      <Column ss:Width="105"/>
      <Column ss:Width="115"/>
      <Column ss:Width="130"/>
      <Column ss:Width="115"/>
      <Column ss:Width="110"/>
      <Column ss:Width="70"/>
      <Column ss:Width="110"/>
      <Column ss:Width="110"/>
      <Row ss:Height="24">
        <Cell ss:StyleID="TitleStyle"><Data ss:Type="String">DATA CALON SANTRI - SANTRIWATI BARU PSB ${escapeXmlCell(
          acadYear
        )} — ${escapeXmlCell(instName.toUpperCase())}</Data></Cell>
      </Row>
      <Row ss:Height="18">
        <Cell ss:StyleID="SubStyle"><Data ss:Type="String">Diekspor pada ${escapeXmlCell(
          generatedWita
        )} WITA · Total: ${applicants.length} Calon Santri</Data></Cell>
      </Row>
      <Row ss:Height="26">
        ${headers
          .map(
            (h) => `<Cell ss:StyleID="HeaderStyle"><Data ss:Type="String">${escapeXmlCell(h)}</Data></Cell>`
          )
          .join('')}
      </Row>
      ${rowsXml}
    </Table>
  </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `Data_PSB_Trubus_Iman_${dateStamp}.xls`);
}

/**
 * 6. EKSPOR MASSAL PDF: Rekapitulasi Data Pendaftar & Status Kelulusan dalam PDF Landscape Multi-Halaman
 */
export async function downloadBulkApplicantsPdf(
  applicants: SantriApplicant[],
  config?: PSBConfig
): Promise<void> {
  const rowsPerPage = 16;
  const totalPages = Math.max(1, Math.ceil(applicants.length / rowsPerPage));
  const pages: Array<{ jpegDataUrl: string; width: number; height: number }> = [];

  for (let p = 0; p < totalPages; p++) {
    const canvas = document.createElement('canvas');
    canvas.width = 1684;
    canvas.height = 1190; // High-res A4 Landscape
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0B4F32';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

    await drawOfficialLetterhead(ctx, canvas.width, config);

    ctx.fillStyle = '#0B4F32';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      `REKAPITULASI DATA CALON SANTRI - SANTRIWATI BARU PSB ${config?.academicYear || '2027–2028'}`,
      55,
      235
    );
    ctx.fillStyle = '#4B5563';
    ctx.font = '15px sans-serif';
    ctx.fillText(
      `Total Data Tereksport: ${applicants.length} Santri   |   Halaman ${p + 1} dari ${totalPages}`,
      55,
      262
    );

    // Table Header
    const startX = 48;
    const tableW = canvas.width - 96;
    const headerY = 285;
    ctx.fillStyle = '#06301E';
    ctx.fillRect(startX, headerY, tableW, 44);

    const cols = [
      { label: 'NO', x: 58 },
      { label: 'NO. REG / TES', x: 105 },
      { label: 'NAMA SANTRI & WALI', x: 295 },
      { label: 'JENJANG', x: 585 },
      { label: 'WHATSAPP', x: 730 },
      { label: 'BSI-VA', x: 905 },
      { label: 'TAHAP / VERIF', x: 1080 },
      { label: 'NILAI & KELULUSAN', x: 1295 },
      { label: 'STATUS WA', x: 1500 }
    ];

    ctx.fillStyle = '#E5C158';
    ctx.font = 'bold 14px sans-serif';
    cols.forEach((c) => ctx.fillText(c.label, c.x, headerY + 28));

    const slice = applicants.slice(p * rowsPerPage, (p + 1) * rowsPerPage);
    slice.forEach((a, i) => {
      const globalIdx = p * rowsPerPage + i + 1;
      const y = headerY + 46 + i * 48;
      ctx.fillStyle = i % 2 === 0 ? '#F9FAFB' : '#FFFFFF';
      ctx.fillRect(startX, y, tableW, 46);
      ctx.strokeStyle = '#E5E7EB';
      ctx.lineWidth = 1;
      ctx.strokeRect(startX, y, tableW, 46);

      ctx.fillStyle = '#111827';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(String(globalIdx), 60, y + 27);

      ctx.fillStyle = '#0B4F32';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(a.registrationNumber, 105, y + 19);
      ctx.fillStyle = '#6B7280';
      ctx.font = '11px monospace';
      ctx.fillText(a.examQueueNumber || 'Belum Adm.300', 105, y + 36);

      ctx.fillStyle = '#111827';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(a.fullName.slice(0, 28), 295, y + 19);
      ctx.fillStyle = '#4B5563';
      ctx.font = '11px sans-serif';
      ctx.fillText(`Wali: ${(a.parentName || '-').slice(0, 24)}`, 295, y + 36);

      ctx.fillStyle = '#111827';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`${a.level} (${a.gender})`, 585, y + 27);

      ctx.font = '12px monospace';
      ctx.fillText((a.whatsapp || '-').slice(0, 15), 730, y + 27);
      ctx.fillText((a.bsiVaNumber || '-').slice(0, 14), 905, y + 27);

      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`Tahap ${a.currentStage} / 6`, 1080, y + 19);
      ctx.fillStyle = a.verificationStatus === 'Terverifikasi' ? '#047857' : '#B45309';
      ctx.font = '11px sans-serif';
      ctx.fillText(a.verificationStatus, 1080, y + 36);

      ctx.fillStyle =
        a.graduationStatus === 'Lulus Seleksi'
          ? '#047857'
          : a.graduationStatus === 'Tidak Lulus'
          ? '#DC2626'
          : '#374151';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(
        `${a.examScore !== undefined ? a.examScore + ' pts · ' : ''}${a.graduationStatus}`,
        1295,
        y + 27
      );

      ctx.fillStyle = a.waSentStatus === 'Sudah Dikirim' ? '#047857' : '#6B7280';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(a.waSentStatus || 'Belum Dikirim', 1500, y + 27);
    });

    pages.push({
      jpegDataUrl: canvas.toDataURL('image/jpeg', 0.92),
      width: canvas.width,
      height: canvas.height
    });
  }

  const pdfBlob = buildMultiPagePdfBlobFromJpegs(pages, 'landscape');
  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerDownload(pdfBlob, `Rekap_Data_PSB_Trubus_Iman_${dateStamp}.pdf`);
}

function wrapLinesForPdfCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = String(text || '').split(/\r?\n/);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let currentLine = '';
    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) lines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) lines.push(currentLine);
  }
  return lines;
}

/**
 * 5. PDF SURAT PERNYATAAN RESMI KESEDIAAN BELAJAR & PENYERAHAN PENDIDIKAN SANTRI
 * Diunduh otomatis ke perangkat pendaftar setelah mengklik Kirim Formulir Pendaftaran,
 * dengan isi pernyataan yang dikelola langsung oleh Admin di Panel Admin.
 */
export async function downloadAgreementStatementPdf(
  applicant: SantriApplicant,
  config?: PSBConfig
): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');

  const instName = config?.institutionName || 'Pondok Pesantren Trubus Iman';
  const acadYear = config?.academicYear || '2027–2028';

  // Paper Background & Official Double Border
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#0B4F32';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(32, 32, canvas.width - 64, canvas.height - 64);

  await drawOfficialLetterhead(ctx, canvas.width, config);

  // Document Title
  ctx.textAlign = 'center';
  ctx.fillStyle = '#06301E';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(
    'SURAT PERNYATAAN RESMI KESEDIAAN BELAJAR &',
    canvas.width / 2,
    246
  );
  ctx.fillText(
    'PENYERAHAN PENDIDIKAN SANTRI KEPADA PONDOK PESANTREN',
    canvas.width / 2,
    278
  );
  ctx.fillStyle = '#C59B27';
  ctx.fillRect(240, 290, canvas.width - 480, 3);

  ctx.fillStyle = '#374151';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(
    `Nomor Registrasi PSB: ${applicant.registrationNumber}  ·  Tahun Ajaran ${acadYear}`,
    canvas.width / 2,
    318
  );

  // Basmalah
  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 24px serif';
  ctx.fillText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', canvas.width / 2, 360);

  // Signer & Student Identity Box
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1F2937';
  ctx.font = '17px sans-serif';
  ctx.fillText(
    'Yang bertanda tangan / menyatakan persetujuan digital di bawah ini:',
    78,
    404
  );

  const identityRows: Array<[string, string]> = [
    ['Nama Orang Tua / Wali', applicant.parentName || '-'],
    ['Nomor WhatsApp / Telepon', applicant.whatsapp || '-'],
    ['Alamat Lengkap Wali', applicant.address || '-'],
    ['Nama Lengkap Calon Santri', applicant.fullName || '-'],
    ['NIK / NISN Calon Santri', `${applicant.nik || '-'} / ${applicant.nisn || '-'}`],
    [
      'Tempat, Tanggal Lahir',
      `${applicant.birthPlace || '-'}, ${applicant.birthDate || '-'}`
    ],
    ['Jenjang & Kategori', `${applicant.level || '-'} (${applicant.gender || '-'})`],
    ['Asal Sekolah Sebelumnya', applicant.previousSchool || '-']
  ];

  identityRows.forEach(([label, val], idx) => {
    const y = 446 + idx * 38;
    if (idx % 2 === 0) {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(78, y - 24, 1084, 34);
    }
    ctx.fillStyle = '#374151';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(label, 92, y);

    ctx.fillStyle = '#06301E';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(`:  ${String(val).slice(0, 74)}`, 340, y);
  });

  // Statement Section Header
  let cursorY = 782;
  ctx.fillStyle = '#ECFDF5';
  ctx.strokeStyle = '#0B4F32';
  ctx.lineWidth = 2;
  ctx.fillRect(78, cursorY, 1084, 42);
  ctx.strokeRect(78, cursorY, 1084, 42);
  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(
    `ISI PERNYATAAN KESEDIAAN BELAJAR DI ${instName.toUpperCase()}`,
    96,
    cursorY + 27
  );

  cursorY += 72;
  const statementBody =
    applicant.agreementStatementSnapshot?.trim() ||
    config?.formConfig?.agreementStatementText?.trim() ||
    [
      `Dengan memohon ridho Allah Subhanahu wa Ta’ala, kami selaku Orang Tua / Wali dari calon santri tersebut di atas dengan penuh kesadaran dan keikhlasan menyatakan:`,
      `1. Menyetujui dan bersedia agar putra/putri kami belajar serta mengikuti seluruh program pendidikan dan pembinaan kepesantrenan di ${instName} hingga selesai.`,
      `2. Menyerahkan sepenuhnya pendidikan akademik, keagamaan, tahfizhul Qur’an, pembinaan akhlak, serta penegakan disiplin putra/putri kami kepada Pimpinan dan Dewan Guru ${instName}.`,
      `3. Sanggup mematuhi seluruh peraturan, tata tertib, norma kesantrian, dan ketentuan administrasi yang ditetapkan oleh ${instName}.`,
      `4. Menerima segala kebijakan dan keputusan pembinaan Pimpinan ${instName} demi kebaikan, keselamatan, dan keberkahan pendidikan putra/putri kami.`
    ].join('\n');

  ctx.fillStyle = '#1F2937';
  ctx.font = '16px sans-serif';
  const wrappedLines = wrapLinesForPdfCanvas(ctx, statementBody, 1068);
  const maxBodyY = 1295;
  for (const line of wrappedLines) {
    if (cursorY > maxBodyY) break;
    if (!line) {
      cursorY += 12;
      continue;
    }
    ctx.fillText(line, 86, cursorY);
    cursorY += 27;
  }

  // Digital Consent Verification Box
  const verifyY = Math.max(cursorY + 18, 1210);
  const clampedVerifyY = Math.min(verifyY, 1320);
  const agreedAtStr = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(applicant.agreementAcceptedAt ? new Date(applicant.agreementAcceptedAt) : new Date());

  ctx.fillStyle = '#FDF8E7';
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 2;
  ctx.fillRect(78, clampedVerifyY, 1084, 78);
  ctx.strokeRect(78, clampedVerifyY, 1084, 78);

  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(
    '✓ STATUS PERSETUJUAN DIGITAL: TELAH DICEKLIS & DISETUJUI SECARA RESMI',
    98,
    clampedVerifyY + 30
  );
  ctx.fillStyle = '#4B5563';
  ctx.font = '14px sans-serif';
  ctx.fillText(
    `Disetujui melalui Formulir Digital PSB pada ${agreedAtStr} WITA oleh ${
      applicant.parentName || applicant.fullName
    } (No. Reg: ${applicant.registrationNumber})`,
    98,
    clampedVerifyY + 56
  );

  // Signature Section
  const signY = 1445;
  const witaDate = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(new Date());

  ctx.fillStyle = '#1F2937';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Mengetahui / Menerima,', 115, signY);
  ctx.fillText(`Panitia PSB ${instName}`, 115, signY + 26);

  // Official Stamp on Left
  ctx.save();
  ctx.strokeStyle = 'rgba(11, 79, 50, 0.78)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(215, signY + 95, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(11, 79, 50, 0.8)';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PANITIA PSB', 215, signY + 91);
  ctx.fillText('TRUBUS IMAN', 215, signY + 107);
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#06301E';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('( Pimpinan / Panitia PSB )', 115, signY + 165);

  // Right signature: Orang Tua / Wali & Santri
  ctx.fillStyle = '#1F2937';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(`Tanah Grogot / Tempat, ${witaDate} WITA`, 720, signY);
  ctx.fillText('Yang Membuat Pernyataan (Orang Tua / Wali),', 720, signY + 26);

  ctx.fillStyle = '#F3F4F6';
  ctx.strokeStyle = '#9CA3AF';
  ctx.lineWidth = 1;
  ctx.strokeRect(720, signY + 50, 125, 62);
  ctx.fillStyle = '#6B7280';
  ctx.font = '12px sans-serif';
  ctx.fillText('Tanda Tangan', 742, signY + 78);
  ctx.fillText('/ Materai Digital', 735, signY + 96);

  ctx.fillStyle = '#06301E';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(
    `( ${(applicant.parentName || applicant.fullName || 'Orang Tua / Wali').slice(0, 32)} )`,
    720,
    signY + 165
  );
  ctx.fillStyle = '#4B5563';
  ctx.font = '14px sans-serif';
  ctx.fillText(`Wali dari Calon Santri: ${applicant.fullName.slice(0, 30)}`, 720, signY + 190);

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const pdfBlob = buildPdfBlobFromJpegDataUrl(jpegDataUrl, canvas.width, canvas.height);
  const safeName = applicant.fullName.replace(/[^a-zA-Z0-9_-]/g, '_');
  triggerDownload(
    pdfBlob,
    `Surat_Pernyataan_Kesediaan_Santri_${applicant.registrationNumber}_${safeName}.pdf`
  );
}

/**
 * 7. PDF DAFTAR HADIR PESERTA UJIAN & WAWANCARA PER RUANGAN (PANITIA & PENGUJI)
 */
export async function downloadInterviewAttendancePdf(
  applicants: SantriApplicant[],
  roomName: string,
  config?: PSBConfig
): Promise<void> {
  const rowsPerPage = 18;
  const totalPages = Math.max(1, Math.ceil(applicants.length / rowsPerPage));
  const pages: Array<{ jpegDataUrl: string; width: number; height: number }> = [];
  const sampleInterview = applicants.find((a) => a.interview?.examinerName)?.interview;

  for (let p = 0; p < totalPages; p++) {
    const canvas = document.createElement('canvas');
    canvas.width = 1240;
    canvas.height = 1754;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0B4F32';
    ctx.lineWidth = 4;
    ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

    await drawOfficialLetterhead(ctx, canvas.width, config);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#06301E';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('DAFTAR HADIR PESERTA UJIAN & WAWANCARA PSB', 56, 236);
    ctx.fillStyle = '#374151';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(
      `Ruang: ${roomName || 'Semua Ruang'}   |   Penguji: ${sampleInterview?.examinerName || 'Dewan Penguji PSB'}   |   Halaman ${p + 1}/${totalPages}`,
      56,
      268
    );

    const startX = 56;
    const tableW = canvas.width - 112;
    const headerY = 296;
    ctx.fillStyle = '#0B4F32';
    ctx.fillRect(startX, headerY, tableW, 44);
    ctx.fillStyle = '#E5C158';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('NO', 68, headerY + 27);
    ctx.fillText('NO. TES / PSB', 118, headerY + 27);
    ctx.fillText('NAMA LENGKAP SANTRI', 325, headerY + 27);
    ctx.fillText('L/P · JENJANG', 655, headerY + 27);
    ctx.fillText('SESI & STATUS', 805, headerY + 27);
    ctx.fillText('TANDA TANGAN', 1020, headerY + 27);

    const slice = applicants.slice(p * rowsPerPage, (p + 1) * rowsPerPage);
    slice.forEach((a, i) => {
      const globalIdx = p * rowsPerPage + i + 1;
      const y = headerY + 46 + i * 64;
      ctx.fillStyle = i % 2 === 0 ? '#F9FAFB' : '#FFFFFF';
      ctx.fillRect(startX, y, tableW, 62);
      ctx.strokeStyle = '#D1D5DB';
      ctx.lineWidth = 1;
      ctx.strokeRect(startX, y, tableW, 62);

      ctx.fillStyle = '#111827';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(String(globalIdx), 72, y + 36);

      ctx.fillStyle = '#0B4F32';
      ctx.font = 'bold 13px monospace';
      ctx.fillText(a.examQueueNumber || '-', 118, y + 26);
      ctx.fillStyle = '#6B7280';
      ctx.font = '12px monospace';
      ctx.fillText(a.registrationNumber, 118, y + 46);

      ctx.fillStyle = '#111827';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(a.fullName.slice(0, 30), 325, y + 26);
      ctx.fillStyle = '#6B7280';
      ctx.font = '12px sans-serif';
      ctx.fillText((a.previousSchool || '-').slice(0, 30), 325, y + 46);

      ctx.fillStyle = '#111827';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(`${a.gender} · ${a.level}`, 655, y + 36);

      ctx.fillStyle = a.interview?.attended ? '#047857' : '#4B5563';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(
        (a.interview?.sessionTime || 'Sesi 1').slice(0, 22),
        805,
        y + 26
      );
      ctx.fillText(a.interview?.attended ? '✓ Hadir (QR)' : 'Belum Scan', 805, y + 46);

      ctx.fillStyle = '#9CA3AF';
      ctx.font = '12px sans-serif';
      ctx.fillText(`${globalIdx}. ......................`, 1020, y + 42);
    });

    const signFootY = 1560;
    ctx.fillStyle = '#1F2937';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(`Penguji / Pengawas Ruang (${roomName || 'PSB'}),`, 780, signFootY);
    ctx.fillText(`( ${sampleInterview?.examinerName || '_______________________'} )`, 780, signFootY + 95);

    pages.push({
      jpegDataUrl: canvas.toDataURL('image/jpeg', 0.92),
      width: canvas.width,
      height: canvas.height
    });
  }

  const pdfBlob = buildMultiPagePdfBlobFromJpegs(pages, 'portrait');
  const safeRoom = (roomName || 'Semua_Ruang').replace(/[^a-zA-Z0-9_-]/g, '_');
  triggerDownload(pdfBlob, `Daftar_Hadir_Wawancara_${safeRoom}.pdf`);
}

/**
 * Draws a clean white-paper formal Kop Surat (Letterhead) for the 9-page PDF Dossier
 * preserving Pondok Pesantren Trubus Iman branding.
 */
async function drawFormalPdfLetterhead(
  ctx: CanvasRenderingContext2D,
  width: number,
  config?: PSBConfig
): Promise<number> {
  const instName = config?.institutionName || 'PONDOK PESANTREN TRUBUS IMAN';
  const instSubtitle =
    config?.institutionSubtitle || "Berfikir Modern, Berakhlak Al-Qur'an";
  const address =
    config?.contact?.address ||
    'Jl. Salak Pondoh, Blok C, Desa Padang Pengrapat, Kec. Tanah Grogot, Kab. Paser, Kalimantan Timur 76251';
  const website = config?.contact?.website || 'trubusiman.sch.id';
  const wa = config?.contact?.whatsapp || '081532920683';
  const emailPart = config?.contact?.email?.trim()
    ? ` / E-mail: ${config.contact.email.trim()}`
    : '';
  const contactLine = `Website: ${website} / Telp/WA: ${wa}${emailPart}`;

  const logoImg = await loadSafeImage(
    config?.logoUrl ||
      'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png'
  );

  if (logoImg) {
    ctx.save();
    ctx.drawImage(logoImg, 68, 34, 108, 108);
    ctx.restore();
  } else {
    drawInstitutionEmblem(ctx, 122, 88, 50);
  }

  ctx.save();
  ctx.textAlign = 'left';
  const textX = 194;
  const maxTextW = width - textX - 70;

  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(
    `Penerimaan Santri/ah Baru Tahun ${config?.academicYear || '2027-2028'}`,
    textX,
    54
  );

  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 32px sans-serif';
  ctx.fillText(instName.toUpperCase(), textX, 90);

  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(instSubtitle, textX, 116);

  ctx.fillStyle = '#1F2937';
  ctx.font = '13.5px sans-serif';
  const addrLines = wrapLinesForPdfCanvas(ctx, address, maxTextW);
  let lineY = 138;
  addrLines.slice(0, 2).forEach((line) => {
    ctx.fillText(line, textX, lineY);
    lineY += 17;
  });
  ctx.fillText(contactLine, textX, lineY);

  const dividerY = Math.max(166, lineY + 12);
  ctx.fillStyle = '#0B4F32';
  ctx.fillRect(65, dividerY, width - 130, 4);
  ctx.fillRect(65, dividerY + 6, width - 130, 1.5);
  ctx.restore();

  return dividerY + 26;
}

function formatIndoDateOnly(raw?: string): string {
  if (!raw || !raw.trim()) return '-';
  const clean = raw.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(clean);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    const dt = new Date(Date.UTC(year, month, day));
    if (!Number.isNaN(dt.getTime())) {
      return new Intl.DateTimeFormat('id-ID', {
        timeZone: 'UTC',
        day: '2-digit',
        month: 'long',
        year: 'numeric'
      }).format(dt);
    }
  }
  const parsed = new Date(clean);
  if (!Number.isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Makassar',
      day: '2-digit',
      month: 'long',
      year: 'numeric'
    }).format(parsed);
  }
  return clean;
}

function formatIndoDateTimeWita(raw?: string): string {
  const dt = raw ? new Date(raw) : new Date();
  if (Number.isNaN(dt.getTime())) return '-';
  const datePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(dt);
  const timePart = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
    .format(dt)
    .replace(/\./g, ':');
  return `${datePart} ${timePart} WITA`;
}

function deriveDossierOrderNumber(applicant: SantriApplicant): string {
  if (applicant.examQueueNumber && applicant.examQueueNumber.trim()) {
    return applicant.examQueueNumber.trim();
  }
  const match = /(\d+)$/.exec(applicant.registrationNumber || '');
  if (match) {
    return String(Number(match[1]));
  }
  return '-';
}

/**
 * Generates and downloads the complete multi-page PDF Dossier matching the official PSB PDF structure:
 * - Form pages (auto-paginated, typically 3 pages): 65 numbered rows across 5 sections + Signature block
 * - Attachment pages (Pages 4-9+): Pas Photo, Akta Kelahiran, Kartu Keluarga, KTP Orang Tua, Rapor (1/2) & (2/2),
 *   plus optional Surat Sehat if attached.
 */
export async function downloadCompleteDossierPdf(
  applicant: SantriApplicant,
  config?: PSBConfig
): Promise<void> {
  const PAGE_W = 1240;
  const PAGE_H = 1754;
  const TABLE_X = 65;
  const TABLE_W = PAGE_W - 130; // 1110
  const COL1_W = 62; // No.
  const COL2_W = 478; // Pertanyaan / Field
  const COL3_W = TABLE_W - COL1_W - COL2_W; // 570 Jawaban
  const FOOTER_LIMIT_Y = PAGE_H - 78;

  const docs = applicant.documents || [];
  const findByDocTypes = (types: string[]) =>
    docs.find((d) => types.includes(d.docType));

  const fotoDoc = findByDocTypes(['foto']);
  const aktaDoc = findByDocTypes(['akta', 'akta_kelahiran']);
  const kkDoc = findByDocTypes(['kk', 'kartu_keluarga']);
  const ktpDoc = findByDocTypes(['ktp_ortu']);
  const rapor1Doc = findByDocTypes(['rapor', 'rapor_sekolah']);
  const rapor2Explicit = findByDocTypes(['rapor_2']);
  const extraRaporDocs = docs.filter(
    (d) =>
      (d.docType === 'rapor' || d.docType === 'rapor_sekolah') &&
      d !== rapor1Doc
  );
  const rapor2Doc = rapor2Explicit || extraRaporDocs[0];
  const suratSehatDoc = findByDocTypes(['surat_sehat']);
  const raporCount = (rapor1Doc ? 1 : 0) + (rapor2Doc ? 1 : 0);

  const pageCanvases: HTMLCanvasElement[] = [];

  const createBlankPage = async (): Promise<{
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    contentTopY: number;
  }> => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    const contentTopY = await drawFormalPdfLetterhead(ctx, PAGE_W, config);
    pageCanvases.push(canvas);
    return { canvas, ctx, contentTopY };
  };

  // --- START PAGE 1 WITH HEADER + META + PAS PHOTO ---
  let activePage = await createBlankPage();
  let curCtx = activePage.ctx;
  let curY = activePage.contentTopY;

  // Title + Meta Left
  curCtx.save();
  curCtx.textAlign = 'left';
  curCtx.fillStyle = '#111827';
  curCtx.font = 'bold 23px sans-serif';
  curCtx.fillText('FORMULIR PENDAFTARAN SANTRI/AH BARU', TABLE_X, curY + 20);

  const metaLines: Array<[string, string]> = [
    ['No. PSB', applicant.registrationNumber || '-'],
    ['No. Urut Pendaftaran', deriveDossierOrderNumber(applicant)],
    ['Tanggal Daftar', formatIndoDateTimeWita(applicant.createdAt)],
    ['Nama', (applicant.fullName || '-').toUpperCase()]
  ];

  let metaY = curY + 56;
  metaLines.forEach(([k, v]) => {
    curCtx.fillStyle = '#1F2937';
    curCtx.font = '16px sans-serif';
    curCtx.fillText(k, TABLE_X, metaY);

    curCtx.fillStyle = '#111827';
    curCtx.font = 'bold 16px sans-serif';
    const wrappedVal = wrapLinesForPdfCanvas(curCtx, `:  ${v}`, 640);
    wrappedVal.forEach((wl, wIdx) => {
      curCtx.fillText(wl, TABLE_X + 225, metaY + wIdx * 22);
    });
    metaY += Math.max(28, wrappedVal.length * 22 + 6);
  });
  curCtx.restore();

  // Pas Photo Top Right (3x4)
  await drawSantriPhotoBox(curCtx, applicant, PAGE_W - TABLE_X - 165, curY + 4, 165, 212);

  curY = Math.max(metaY + 12, curY + 234);

  type TableSection = {
    title: string;
    rows: Array<[number, string, string]>;
  };

  const targetClassDisplay =
    applicant.targetClass?.trim() ||
    (applicant.level ? `KELAS ${applicant.level}` : '-');

  const sections: TableSection[] = [
    {
      title: 'DATA DIRI CALON SANTRI/AH',
      rows: [
        [1, 'NOMOR INDUK KEPENDUDUKAN (NIK)', applicant.nik || '-'],
        [2, 'NAMA LENGKAP CALON SANTRI/AH', applicant.fullName || '-'],
        [3, 'NOMOR WHATSAPP (WA)', applicant.whatsapp || '-'],
        [4, 'EMAIL AKTIF', applicant.email || '-'],
        [
          5,
          'JENIS KELAMIN',
          applicant.gender === 'Putri' ? 'PEREMPUAN' : 'LAKI-LAKI'
        ],
        [6, 'KELAS YANG DITUJU', targetClassDisplay],
        [7, 'TEMPAT LAHIR', applicant.birthPlace || '-'],
        [8, 'TANGGAL LAHIR', formatIndoDateOnly(applicant.birthDate)],
        [9, 'ALAMAT LENGKAP', applicant.address || '-'],
        [10, 'KOTA/KABUPATEN', applicant.city || '-'],
        [11, 'PROVINSI', applicant.province || '-'],
        [12, 'NOMOR INDUK SISWA NASIONAL (NISN)', applicant.nisn || '-'],
        [
          13,
          'NOMOR POKOK SEKOLAH NASIONAL (NPSN) SEKOLAH ASAL',
          applicant.previousSchoolNpsn || '-'
        ],
        [14, 'NAMA SEKOLAH ASAL', applicant.previousSchool || '-'],
        [15, 'ALAMAT SEKOLAH ASAL', applicant.previousSchoolAddress || '-'],
        [
          16,
          'PAS PHOTO',
          fotoDoc ? 'Terlampir (lihat halaman lampiran)' : 'Belum diunggah'
        ]
      ]
    },
    {
      title: 'DATA DIRI ORANG TUA',
      rows: [
        [
          17,
          'NAMA LENGKAP AYAH',
          applicant.fatherName || applicant.parentName || '-'
        ],
        [18, 'TEMPAT LAHIR AYAH', applicant.fatherBirthPlace || '-'],
        [
          19,
          'TANGGAL LAHIR AYAH',
          formatIndoDateOnly(applicant.fatherBirthDate)
        ],
        [20, 'PROFESI AYAH', applicant.fatherProfession || '-'],
        [21, 'PENDIDIKAN TERAKHIR AYAH', applicant.fatherEducation || '-'],
        [22, 'PENGHASILAN AYAH PER BULAN', applicant.fatherIncome || '-'],
        [23, 'NAMA LENGKAP IBU', applicant.motherName || '-'],
        [24, 'TEMPAT LAHIR IBU', applicant.motherBirthPlace || '-'],
        [25, 'TANGGAL LAHIR IBU', formatIndoDateOnly(applicant.motherBirthDate)],
        [26, 'PROFESI IBU', applicant.motherProfession || '-'],
        [27, 'PENDIDIKAN TERAKHIR IBU', applicant.motherEducation || '-'],
        [28, 'PENGHASILAN IBU PER BULAN', applicant.motherIncome || '-'],
        [
          29,
          'ORGANISASI MASYARAKAT YANG DIIKUTI',
          applicant.organization || 'Tidak Ada'
        ]
      ]
    },
    {
      title: 'LAMPIRAN BERKAS',
      rows: [
        [
          30,
          'FILE/FOTO AKTA KELAHIRAN CALON SANTRI/AH',
          aktaDoc ? 'Terlampir (lihat halaman lampiran)' : 'Belum diunggah'
        ],
        [
          31,
          'FILE/FOTO KARTU KELUARGA',
          kkDoc ? 'Terlampir (lihat halaman lampiran)' : 'Belum diunggah'
        ],
        [
          32,
          'FILE/FOTO KTP ORANG TUA',
          ktpDoc ? 'Terlampir (lihat halaman lampiran)' : 'Belum diunggah'
        ],
        [
          33,
          'FILE/FOTO RAPOR SEKOLAH FORMAL TERAKHIR CALON SANTRI/AH',
          raporCount > 0
            ? `Terlampir (lihat halaman lampiran) - ${raporCount} foto`
            : 'Belum diunggah'
        ]
      ]
    },
    {
      title: 'ANGKET DATA TAMBAHAN',
      rows: [
        [
          34,
          'Apa tujuan ananda belajar di Pondok Pesantren Trubus Iman?',
          applicant.angketTujuan || '-'
        ],
        [
          35,
          'Atas kemauan siapa ananda berkeinginan untuk belajar di Pondok Pesantren Trubus Iman?',
          applicant.angketKemauan || '-'
        ],
        [
          36,
          'Apakah ananda sebelumnya pernah belajar di pondok pesantren? Jika pernah, sebutkan nama pesantren tersebut!',
          applicant.angketPernahPondok || '-'
        ],
        [
          37,
          'Pernahkah ananda mengikuti ujian masuk di Pondok Pesantren Trubus Iman sebelum ini? Jika pernah, pada tahun berapa ananda mengikutinya?',
          applicant.angketPernahUjian || '-'
        ],
        [
          38,
          'Apakah ananda memiliki saudara/i yang sedang/telah menempuh pendidikan di Pondok Pesantren Trubus Iman? Jika ada, sebutkan nama, kelas, atau alumni tahun berapa!',
          applicant.angketSaudara || '-'
        ],
        [
          39,
          'Siapakah yang akan bertanggung jawab membiayai ananda selama proses pendidikan di Pondok Pesantren Trubus Iman?',
          applicant.angketPenanggungJawab || '-'
        ],
        [
          40,
          'Penyakit apa yang pernah ananda derita, dan penyakit apa yang ananda keluhkan sekarang?',
          applicant.angketPenyakitDahulu || '-'
        ],
        [
          41,
          'Apakah ananda memiliki riwayat penyakit menular?',
          applicant.angketPenyakitMenular || '-'
        ],
        [
          42,
          'Apabila belum diterima di Pondok Pesantren Trubus Iman pada ujian masuk tahun ini, apakah rencana ananda?',
          applicant.angketBelumDiterima || '-'
        ]
      ]
    },
    {
      title: 'FORMULIR KESEHATAN',
      rows: [
        [
          43,
          'Apakah ananda mempunyai riwayat penyakit tertentu?',
          applicant.healthPenyakitTertentu || '-'
        ],
        [
          47,
          'Pernahkah ananda menjalani rawat inap?',
          applicant.healthRawatInap || '-'
        ],
        [
          48,
          'Jika Ya, kapan ananda dirawat inap?',
          applicant.healthRawatInapKapan || '-'
        ],
        [49, 'Apa diagnosanya?', applicant.healthDiagnosa || '-'],
        [
          50,
          'Pernahkah ananda menjalani operasi?',
          applicant.healthOperasi || '-'
        ],
        [
          53,
          'Apakah ananda mempunyai alergi pada benda/makanan tertentu (seperti gatal-gatal, asma)?',
          applicant.healthAlergi || '-'
        ],
        [
          54,
          'Apakah ananda mempunyai permasalahan pada kulit?',
          applicant.healthKulit || '-'
        ],
        [
          55,
          'Apakah ananda mengidap epilepsi/ayan?',
          applicant.healthEpilepsi || '-'
        ],
        [
          59,
          'Apakah ananda dalam masa pengobatan?',
          applicant.healthPengobatan || '-'
        ],
        [
          61,
          'Adakah obat yang rutin dikonsumsi oleh ananda?',
          applicant.healthObatRutin || '-'
        ],
        [
          63,
          'Apakah ananda mempunyai riwayat penyakit menular tertentu (seperti campak, gondongan, tuberkulosis, cacar)?',
          applicant.healthRiwayatMenular || '-'
        ],
        [
          64,
          'Apakah ananda mempunyai penyakit bawaan (seperti jantung, asma, diabetes, dll)?',
          applicant.healthPenyakitBawaan || '-'
        ],
        [
          65,
          'Apakah ananda memiliki masalah kesehatan pada gigi dan mulut?',
          applicant.healthGigi || '-'
        ]
      ]
    }
  ];

  const LINE_H = 22;
  const CELL_PAD_Y = 9;
  const SECTION_H = 34;

  const drawSectionBar = (title: string) => {
    curCtx.save();
    curCtx.fillStyle = '#0B4F32';
    curCtx.fillRect(TABLE_X, curY, TABLE_W, SECTION_H);
    curCtx.strokeStyle = '#1F2937';
    curCtx.lineWidth = 1.2;
    curCtx.strokeRect(TABLE_X, curY, TABLE_W, SECTION_H);
    curCtx.fillStyle = '#FFFFFF';
    curCtx.font = 'bold 15px sans-serif';
    curCtx.textAlign = 'left';
    curCtx.fillText(title, TABLE_X + 14, curY + 22);
    curCtx.restore();
    curY += SECTION_H;
  };

  const measureRow = (no: number, label: string, val: string) => {
    curCtx.font = '14.5px sans-serif';
    const labelLines = wrapLinesForPdfCanvas(curCtx, label, COL2_W - 22);
    curCtx.font = 'bold 14.5px sans-serif';
    const valLines = wrapLinesForPdfCanvas(curCtx, val || '-', COL3_W - 24);
    const maxLines = Math.max(1, labelLines.length, valLines.length);
    const rowH = Math.max(33, maxLines * LINE_H + CELL_PAD_Y * 2 - 4);
    return { no, labelLines, valLines, rowH };
  };

  for (const section of sections) {
    // Ensure section header fits with at least first row
    const firstRowMetrics = section.rows[0]
      ? measureRow(section.rows[0][0], section.rows[0][1], section.rows[0][2])
      : { rowH: 34 };
    if (curY + SECTION_H + firstRowMetrics.rowH > FOOTER_LIMIT_Y) {
      activePage = await createBlankPage();
      curCtx = activePage.ctx;
      curY = activePage.contentTopY;
    }

    drawSectionBar(section.title);

    for (const [no, label, val] of section.rows) {
      const m = measureRow(no, label, val);
      if (curY + m.rowH > FOOTER_LIMIT_Y) {
        activePage = await createBlankPage();
        curCtx = activePage.ctx;
        curY = activePage.contentTopY;
      }

      // Row outer & column borders
      curCtx.save();
      curCtx.fillStyle = '#FFFFFF';
      curCtx.fillRect(TABLE_X, curY, TABLE_W, m.rowH);
      curCtx.strokeStyle = '#1F2937';
      curCtx.lineWidth = 1;
      curCtx.strokeRect(TABLE_X, curY, COL1_W, m.rowH);
      curCtx.strokeRect(TABLE_X + COL1_W, curY, COL2_W, m.rowH);
      curCtx.strokeRect(TABLE_X + COL1_W + COL2_W, curY, COL3_W, m.rowH);

      curCtx.textAlign = 'left';
      curCtx.fillStyle = '#111827';
      curCtx.font = '14.5px sans-serif';
      curCtx.fillText(`${m.no}.`, TABLE_X + 12, curY + CELL_PAD_Y + 14);

      m.labelLines.forEach((line, lIdx) => {
        curCtx.fillText(
          line,
          TABLE_X + COL1_W + 10,
          curY + CELL_PAD_Y + 14 + lIdx * LINE_H
        );
      });

      curCtx.font = 'bold 14.5px sans-serif';
      m.valLines.forEach((line, vIdx) => {
        curCtx.fillText(
          line,
          TABLE_X + COL1_W + COL2_W + 12,
          curY + CELL_PAD_Y + 14 + vIdx * LINE_H
        );
      });
      curCtx.restore();

      curY += m.rowH;
    }
  }

  // Signature block below table on last form page
  if (curY + 185 > FOOTER_LIMIT_Y) {
    activePage = await createBlankPage();
    curCtx = activePage.ctx;
    curY = activePage.contentTopY;
  }

  curY += 26;
  curCtx.save();
  curCtx.fillStyle = '#111827';
  curCtx.font = '15.5px sans-serif';
  curCtx.textAlign = 'left';
  curCtx.fillText(
    'Dengan ini saya menyatakan bahwa data yang diisikan pada formulir ini adalah benar dan dapat dipertanggungjawabkan.',
    TABLE_X,
    curY
  );

  const signerX = PAGE_W - TABLE_X - 290;
  curCtx.textAlign = 'center';
  curCtx.fillText('Orang Tua / Wali,', signerX + 145, curY + 38);

  const parentSignerName =
    (applicant.fatherName || applicant.parentName || '').trim();
  curCtx.font = 'bold 15px sans-serif';
  curCtx.fillText(
    parentSignerName
      ? `( ${parentSignerName} )`
      : '( ................................................ )',
    signerX + 145,
    curY + 148
  );
  curCtx.restore();

  // --- ATTACHMENT PAGES (Pages 4-9 matching sample PDF, plus optional Surat Sehat if uploaded) ---
  const lampiranPages: Array<{
    title: string;
    doc: typeof fotoDoc;
    fallbackText: string;
  }> = [
    {
      title: 'LAMPIRAN No. 16 - PAS PHOTO',
      doc: fotoDoc,
      fallbackText: 'Pas Photo belum diunggah oleh pendaftar.'
    },
    {
      title: 'LAMPIRAN No. 30 - FILE/FOTO AKTA KELAHIRAN CALON SANTRI/AH',
      doc: aktaDoc,
      fallbackText: 'Akta Kelahiran belum diunggah oleh pendaftar.'
    },
    {
      title: 'LAMPIRAN No. 31 - FILE/FOTO KARTU KELUARGA',
      doc: kkDoc,
      fallbackText: 'Kartu Keluarga belum diunggah oleh pendaftar.'
    },
    {
      title: 'LAMPIRAN No. 32 - FILE/FOTO KTP ORANG TUA',
      doc: ktpDoc,
      fallbackText: 'KTP Orang Tua belum diunggah oleh pendaftar.'
    },
    {
      title:
        'LAMPIRAN No. 33 - FILE/FOTO RAPOR SEKOLAH FORMAL TERAKHIR CALON SANTRI/AH (1/2)',
      doc: rapor1Doc,
      fallbackText: 'Rapor Sekolah Formal (1/2) belum diunggah oleh pendaftar.'
    },
    {
      title:
        'LAMPIRAN No. 33 - FILE/FOTO RAPOR SEKOLAH FORMAL TERAKHIR CALON SANTRI/AH (2/2)',
      doc: rapor2Doc,
      fallbackText: 'Rapor Sekolah Formal (2/2) belum diunggah oleh pendaftar.'
    }
  ];

  if (suratSehatDoc) {
    lampiranPages.push({
      title: 'LAMPIRAN TAMBAHAN - SURAT KETERANGAN SEHAT',
      doc: suratSehatDoc,
      fallbackText: 'Surat Keterangan Sehat terlampir di arsip.'
    });
  }

  for (const lamp of lampiranPages) {
    const attPage = await createBlankPage();
    const ctxL = attPage.ctx;
    const topY = attPage.contentTopY;

    ctxL.save();
    ctxL.fillStyle = '#111827';
    ctxL.font = 'bold 20px sans-serif';
    ctxL.textAlign = 'left';
    ctxL.fillText(lamp.title, TABLE_X, topY + 18);

    const imgUrl = lamp.doc?.localDataUrl || lamp.doc?.driveWebViewLink;
    const loadedImg = await loadSafeImage(imgUrl);

    const boxX = TABLE_X;
    const boxY = topY + 38;
    const boxW = TABLE_W;
    const boxH = FOOTER_LIMIT_Y - boxY - 12;

    if (loadedImg) {
      const ratio = Math.min(boxW / loadedImg.width, boxH / loadedImg.height);
      const dw = loadedImg.width * ratio;
      const dh = loadedImg.height * ratio;
      const dx = boxX + (boxW - dw) / 2;
      const dy = boxY + (boxH - dh) / 2;
      ctxL.drawImage(loadedImg, dx, dy, dw, dh);
    } else if (lamp.doc) {
      ctxL.fillStyle = '#F8FAFC';
      ctxL.fillRect(boxX + 40, boxY + 140, boxW - 80, 420);
      ctxL.strokeStyle = '#CBD5E1';
      ctxL.lineWidth = 2;
      ctxL.strokeRect(boxX + 40, boxY + 140, boxW - 80, 420);

      ctxL.textAlign = 'center';
      ctxL.fillStyle = '#0B4F32';
      ctxL.font = 'bold 22px sans-serif';
      ctxL.fillText(
        'BERKAS TERUNGGAH (FORMAT NON-GAMBAR / PDF)',
        PAGE_W / 2,
        boxY + 250
      );
      ctxL.fillStyle = '#111827';
      ctxL.font = 'bold 18px sans-serif';
      ctxL.fillText(
        `Nama File: ${lamp.doc.fileName || '-'}`,
        PAGE_W / 2,
        boxY + 305
      );
      ctxL.fillStyle = '#475569';
      ctxL.font = '15px sans-serif';
      ctxL.fillText(
        `Ukuran: ${Math.max(1, Math.round((lamp.doc.fileSize || 0) / 1024))} KB  |  Diunggah: ${formatIndoDateTimeWita(lamp.doc.uploadedAt)}`,
        PAGE_W / 2,
        boxY + 345
      );
      const docUrlText = resolveDocumentClickableUrl(
        applicant,
        lamp.doc.driveWebViewLink,
        lamp.doc.docType
      );
      ctxL.fillStyle = '#1D4ED8';
      ctxL.font = '14px monospace';
      wrapLinesForPdfCanvas(ctxL, docUrlText, boxW - 140)
        .slice(0, 2)
        .forEach((uLine, uIdx) => {
          ctxL.fillText(uLine, PAGE_W / 2, boxY + 400 + uIdx * 22);
        });
    } else {
      ctxL.fillStyle = '#F8FAFC';
      ctxL.fillRect(boxX + 60, boxY + 200, boxW - 120, 320);
      ctxL.strokeStyle = '#CBD5E1';
      ctxL.setLineDash([8, 6]);
      ctxL.lineWidth = 2;
      ctxL.strokeRect(boxX + 60, boxY + 200, boxW - 120, 320);
      ctxL.setLineDash([]);

      ctxL.textAlign = 'center';
      ctxL.fillStyle = '#64748B';
      ctxL.font = 'bold 20px sans-serif';
      ctxL.fillText(lamp.fallbackText, PAGE_W / 2, boxY + 365);
    }
    ctxL.restore();
  }

  // --- STAMP ACCURATE FOOTER ON EVERY PAGE ---
  const printedWitaStr = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
    .format(new Date())
    .replace(/\./g, ':');

  const totalPages = pageCanvases.length;
  const pages: Array<{ jpegDataUrl: string; width: number; height: number }> = [];

  pageCanvases.forEach((canvas, idx) => {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.save();
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(TABLE_X, PAGE_H - 54);
      ctx.lineTo(PAGE_W - TABLE_X, PAGE_H - 54);
      ctx.stroke();

      ctx.fillStyle = '#6B7280';
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        `Formulir PSB ${applicant.registrationNumber} - ${applicant.fullName} | Dicetak ${printedWitaStr} WITA`,
        TABLE_X,
        PAGE_H - 30
      );
      ctx.textAlign = 'right';
      ctx.fillText(
        `Halaman ${idx + 1} / ${totalPages}`,
        PAGE_W - TABLE_X,
        PAGE_H - 30
      );
      ctx.restore();
    }
    pages.push({
      jpegDataUrl: canvas.toDataURL('image/jpeg', 0.92),
      width: canvas.width,
      height: canvas.height
    });
  });

  const pdfBlob = buildMultiPagePdfBlobFromJpegs(pages, 'portrait');
  const safeName = (applicant.fullName || 'Santri').replace(/[^a-zA-Z0-9_-]/g, '_');
  triggerDownload(
    pdfBlob,
    `Formulir-PSB-${applicant.registrationNumber}-${safeName}.pdf`
  );
}





