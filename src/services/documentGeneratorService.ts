import {
  AcademicGradeRecord,
  ActiveStudentRecord,
  PSBConfig,
  SantriApplicant,
  TahfizhLogRecord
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
    'Jl. Padat Karya Desa Padang Pengrapat, Kec. Tanah Grogot, Kab. Paser, Kalimantan Timur 76251';
  const contactLine = `Telp/WA: ${config?.contact?.whatsapp || '085645375707'}  |  Email: ${
    config?.contact?.email || 'psb@trubusiman.ponpes.id'
  }  |  Website: ${config?.contact?.website || 'trubusiman.sch.id'}`;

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
  const rows: Array<[string, string]> = [
    ['Nomor Urut Tes Masuk', applicant.examQueueNumber || 'Menunggu Upload Bukti Adm. PSB 300'],
    ['Nomor Pendaftaran PSB', applicant.registrationNumber],
    ['Nama Lengkap Peserta', applicant.fullName],
    ['NIK / NISN', `${applicant.nik} / ${applicant.nisn || '-'}`],
    ['Jenjang & Kategori', `${applicant.level} (${applicant.gender})`],
    ['Asal Sekolah', applicant.previousSchool || '-'],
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
    const y = 330 + idx * 42;
    if (idx % 2 === 0) {
      ctx.fillStyle = '#F2EFE6';
      ctx.fillRect(infoX, y - 26, 825, 36);
    }
    ctx.fillStyle = '#374151';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(label, infoX + 14, y);

    ctx.fillStyle = '#06301E';
    ctx.font = idx === 0 || idx === 1 ? 'bold 18px monospace' : 'bold 17px sans-serif';
    ctx.fillText(`:  ${val}`.slice(0, 52), infoX + 255, y);
  });

  // Exam Schedule & Materials Box
  const schedY = 620;
  ctx.fillStyle = '#ECFDF5';
  ctx.strokeStyle = '#0B4F32';
  ctx.lineWidth = 2;
  ctx.fillRect(infoX, schedY, 540, 190);
  ctx.strokeRect(infoX, schedY, 540, 190);

  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('JADWAL & MATERI TES SELEKSI MASUK:', infoX + 18, schedY + 32);

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('• Waktu Ujian   : 24 – 26 Desember 2026 (08.00 WITA – Selesai)', infoX + 18, schedY + 64);
  ctx.fillText('• Lokasi Ujian  : Kampus Pondok Pesantren Trubus Iman, Kab. Paser', infoX + 18, schedY + 92);
  ctx.fillText('• Materi Ujian  : 1. Tes Baca & Tahfizh Al-Qur’an', infoX + 18, schedY + 120);
  ctx.fillText('                  2. Tes Akademik Dasar & Psikotes', infoX + 18, schedY + 144);
  ctx.fillText('                  3. Wawancara Calon Santri & Wali Santri', infoX + 18, schedY + 168);

  // Examiner Stamp & Signature Box
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 2;
  ctx.fillRect(915, schedY, 265, 190);
  ctx.strokeRect(915, schedY, 265, 190);

  ctx.fillStyle = '#06301E';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LEGALISASI PANITIA PSB', 1047, schedY + 30);

  // Stamp circle
  ctx.strokeStyle = 'rgba(11, 79, 50, 0.8)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(1047, schedY + 95, 38, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(11, 79, 50, 0.8)';
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText('TERVERIFIKASI', 1047, schedY + 92);
  ctx.fillText('PANITIA PSB', 1047, schedY + 106);

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('Panitia Ujian PSB Trubus Iman', 1047, schedY + 170);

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
    `  di nomor ${config?.contact?.whatsapp || '085645375707'} dengan menyertakan Surat Keputusan Kelulusan ini.`,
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

/**
 * 7. RAPOR AKADEMIK & MUTABA'AH TAHFIZH PDF (Modul Guru)
 */
export async function downloadAcademicReportPdf(
  student: ActiveStudentRecord,
  grades: AcademicGradeRecord[],
  tahfizhLogs: TahfizhLogRecord[],
  semester: string,
  config?: PSBConfig
): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context tidak tersedia.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#0B4F32';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);
  ctx.strokeStyle = '#C59B27';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(32, 32, canvas.width - 64, canvas.height - 64);

  await drawOfficialLetterhead(ctx, canvas.width, config);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#06301E';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('RAPOR AKADEMIK & CAPAIAN TAHFIZHUL QUR’AN SANTRI', canvas.width / 2, 245);
  ctx.fillStyle = '#C59B27';
  ctx.fillRect(280, 256, canvas.width - 560, 3);
  ctx.fillStyle = '#374151';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(`SEMESTER: ${semester.toUpperCase()}  |  TAHUN AJARAN ${config?.academicYear || '2027–2028'}`, canvas.width / 2, 282);

  // Identity grid
  ctx.textAlign = 'left';
  const idRows: Array<[string, string]> = [
    ['Nomor Induk Santri (NIS)', student.nis],
    ['Nama Lengkap Santri', student.fullName],
    ['Kelas / Jenjang', `${student.className} (${student.level})`],
    ['Halaqah & Asrama', `${student.halaqahName} · ${student.dormitoryRoom}`],
    ['Nama Wali Santri', `${student.parentName} (WA: ${student.whatsapp})`]
  ];
  idRows.forEach(([label, val], idx) => {
    const y = 335 + idx * 36;
    ctx.fillStyle = idx % 2 === 0 ? '#F3F4F6' : '#FFFFFF';
    ctx.fillRect(65, y - 22, 1110, 32);
    ctx.fillStyle = '#374151';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(label, 80, y);
    ctx.fillStyle = '#06301E';
    ctx.fillText(`:  ${val}`, 330, y);
  });

  // Academic Table
  const acadY = 535;
  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('A. CAPAIAN NILAI MATA PELAJARAN AKADEMIK & DINIYAH', 65, acadY);

  ctx.fillStyle = '#0B4F32';
  ctx.fillRect(65, acadY + 14, 1110, 40);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('NO', 80, acadY + 40);
  ctx.fillText('MATA PELAJARAN', 135, acadY + 40);
  ctx.fillText('TUGAS', 540, acadY + 40);
  ctx.fillText('UTS', 630, acadY + 40);
  ctx.fillText('UAS', 715, acadY + 40);
  ctx.fillText('RATA-RATA', 800, acadY + 40);
  ctx.fillText('PREDIKAT', 915, acadY + 40);
  ctx.fillText('CATATAN USTADZ', 1010, acadY + 40);

  const studentGrades = grades.filter((g) => g.studentId === student.id && g.semester === semester);
  if (studentGrades.length === 0) {
    ctx.fillStyle = '#6B7280';
    ctx.font = 'italic 15px sans-serif';
    ctx.fillText('Belum ada nilai mata pelajaran yang diinput untuk semester ini.', 80, acadY + 92);
  } else {
    studentGrades.slice(0, 10).forEach((g, idx) => {
      const y = acadY + 86 + idx * 42;
      ctx.fillStyle = idx % 2 === 1 ? '#F9FAFB' : '#FFFFFF';
      ctx.fillRect(65, y - 24, 1110, 40);
      ctx.strokeStyle = '#E5E7EB';
      ctx.strokeRect(65, y - 24, 1110, 40);

      ctx.fillStyle = '#111827';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(String(idx + 1), 84, y);
      ctx.fillText(g.subject.slice(0, 36), 135, y);
      ctx.fillText(String(g.taskScore), 550, y);
      ctx.fillText(String(g.midtermScore), 635, y);
      ctx.fillText(String(g.finalScore), 720, y);
      ctx.fillStyle = '#0B4F32';
      ctx.fillText(String(g.averageScore), 815, y);
      ctx.fillText(g.predicate, 935, y);
      ctx.fillStyle = '#4B5563';
      ctx.font = '12px sans-serif';
      ctx.fillText((g.teacherNotes || 'Baik').slice(0, 22), 1010, y);
    });
  }

  // Tahfizh Section
  const thfY = 1040;
  ctx.fillStyle = '#0B4F32';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText("B. CATATAN TERKINI MUTABA'AH TAHFIZHUL QUR'AN", 65, thfY);

  ctx.fillStyle = '#C59B27';
  ctx.fillRect(65, thfY + 14, 1110, 38);
  ctx.fillStyle = '#06301E';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('TANGGAL', 80, thfY + 38);
  ctx.fillText('KATEGORI', 220, thfY + 38);
  ctx.fillText('JUZ & SURAH / AYAT', 430, thfY + 38);
  ctx.fillText('KELANCARAN', 820, thfY + 38);
  ctx.fillText('TAJWID', 990, thfY + 38);

  const studentLogs = tahfizhLogs.filter((t) => t.studentId === student.id);
  if (studentLogs.length === 0) {
    ctx.fillStyle = '#6B7280';
    ctx.font = 'italic 15px sans-serif';
    ctx.fillText("Belum ada rekaman setoran mutaba'ah tahfizh.", 80, thfY + 86);
  } else {
    studentLogs.slice(0, 6).forEach((log, idx) => {
      const y = thfY + 84 + idx * 42;
      ctx.fillStyle = idx % 2 === 1 ? '#F9FAFB' : '#FFFFFF';
      ctx.fillRect(65, y - 24, 1110, 40);
      ctx.strokeStyle = '#E5E7EB';
      ctx.strokeRect(65, y - 24, 1110, 40);

      ctx.fillStyle = '#111827';
      ctx.font = '13px monospace';
      ctx.fillText(log.date, 80, y);
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(log.category.slice(0, 22), 220, y);
      ctx.fillText(`Juz ${log.juzNumber} — ${log.surahAndVerses}`.slice(0, 38), 430, y);
      ctx.fillStyle = '#047857';
      ctx.fillText(log.fluencyGrade, 820, y);
      ctx.fillText(`${log.tajwidScore}`, 1005, y);
    });
  }

  // Signature Footer
  const witaDate = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(new Date());

  ctx.fillStyle = '#111827';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('Orang Tua / Wali Santri,', 110, 1445);
  ctx.fillText(`( ${student.parentName || '__________________'} )`, 110, 1595);

  ctx.fillText(`Tanah Grogot, ${witaDate} WITA`, 790, 1420);
  ctx.fillText('Wali Kelas / Musyrif Tahfizh,', 790, 1445);
  ctx.fillStyle = '#0B4F32';
  ctx.fillText('( Ustadz / Ustadzah Pengampu )', 790, 1595);

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const pdfBlob = buildPdfBlobFromJpegDataUrl(jpegDataUrl, canvas.width, canvas.height);
  const safeName = student.fullName.replace(/[^a-zA-Z0-9_-]/g, '_');
  triggerDownload(pdfBlob, `Rapor_Santri_${student.nis}_${safeName}.pdf`);
}
