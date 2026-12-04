import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { SantriApplicant, UploadedDocumentMeta } from '../types';

export const SCOPES = [
  'https://www.googleapis.com/auth/drive.file'
];

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));
provider.setCustomParameters({ prompt: 'select_account' });

// Flag to indicate if we are in the middle of a sign-in flow.
let isSigningIn = false;
// Cache the access token strictly in memory (never in localStorage/sessionStorage).
let cachedAccessToken: string | null = null;
let cachedUserEmail: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        if (onAuthFailure) onAuthFailure();
      }
    } else {
      if (!cachedAccessToken) {
        if (onAuthFailure) onAuthFailure();
      }
    }
  });
};

/**
 * Dynamically loads Google Identity Services (GIS) OAuth2 Token Client as a fallback
 * if Firebase signInWithPopup fails due to custom domain restrictions (e.g. *.vercel.app).
 */
function loadGisScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if ((window as any).google?.accounts?.oauth2) {
      resolve();
      return;
    }
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Gagal memuat Google Identity Services.')));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Gagal memuat Google Identity Services.'));
    document.head.appendChild(script);
  });
}

async function signInWithGisFallback(): Promise<{
  email: string;
  displayName: string;
  accessToken: string;
}> {
  const clientId = (firebaseConfig as any).oAuthClientId;
  if (!clientId) {
    throw new Error('OAuth Client ID tidak ditemukan pada konfigurasi aplikasi.');
  }

  await loadGisScript();

  return new Promise((resolve, reject) => {
    const tokenClient = (window as any).google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: [...SCOPES, 'https://www.googleapis.com/auth/userinfo.email', 'https://www.googleapis.com/auth/userinfo.profile'].join(' '),
      prompt: 'select_account',
      callback: async (tokenResponse: any) => {
        if (tokenResponse?.error) {
          reject(new Error(`Google OAuth Error: ${tokenResponse.error_description || tokenResponse.error}`));
          return;
        }
        const accessToken = tokenResponse?.access_token;
        if (!accessToken) {
          reject(new Error('Gagal mendapatkan access token dari Google OAuth.'));
          return;
        }
        cachedAccessToken = accessToken;

        // Fetch user email from Google userinfo or Drive about endpoint
        let email = 'Admin Google Drive';
        let displayName = 'Panitia PSB Trubus Iman';
        try {
          const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${accessToken}` }
          });
          if (infoRes.ok) {
            const info = await infoRes.json();
            email = info.email || email;
            displayName = info.name || displayName;
          }
        } catch {
          // ignore userinfo error
        }
        cachedUserEmail = email;
        resolve({ email, displayName, accessToken });
      },
      error_callback: (err: any) => {
        reject(new Error(err?.message || 'Popup login Google ditutup atau diblokir oleh browser.'));
      }
    });

    tokenClient.requestAccessToken();
  });
}

export const googleSignIn = async (): Promise<{
  user: { email: string | null; displayName: string | null };
  accessToken: string;
} | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Gagal mendapatkan access token Google Drive dari Firebase Auth.');
    }

    cachedAccessToken = credential.accessToken;
    cachedUserEmail = result.user.email || 'Admin Google Drive';
    return {
      user: {
        email: result.user.email,
        displayName: result.user.displayName
      },
      accessToken: cachedAccessToken
    };
  } catch (error: any) {
    console.warn('Firebase signInWithPopup warning, attempting GIS OAuth fallback if applicable:', error?.code || error?.message);

    // If user explicitly closed the popup, report clearly
    if (error?.code === 'auth/popup-closed-by-user' || error?.code === 'auth/cancelled-popup-request') {
      throw new Error('Jendela login Google ditutup sebelum otorisasi selesai. Silakan klik tombol Sign in with Google kembali.');
    }

    // Fallback to Google Identity Services OAuth2 Token Client (e.g. on custom domains or if Firebase auth domain is restricted)
    try {
      const gisResult = await signInWithGisFallback();
      return {
        user: {
          email: gisResult.email,
          displayName: gisResult.displayName
        },
        accessToken: gisResult.accessToken
      };
    } catch (fallbackErr: any) {
      console.error('Google Sign-In error:', fallbackErr);
      throw new Error(
        fallbackErr?.message ||
          error?.message ||
          'Gagal menghubungkan akun Google Drive. Pastikan popup browser tidak diblokir.'
      );
    }
  } finally {
    isSigningIn = false;
  }
};

/**
 * Allows connecting / verifying an OAuth 2.0 Access Token directly in memory
 * if popup windows are blocked by the user's browser environment.
 */
export async function connectWithManualAccessToken(rawToken: string): Promise<{
  email: string;
  displayName: string;
  accessToken: string;
}> {
  const token = rawToken.trim();
  if (!token) {
    throw new Error('Masukkan Access Token Google Drive terlebih dahulu.');
  }

  // Test token by creating/checking folder or calling oauth2 tokeninfo
  const res = await fetch(
    `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(token)}`
  );
  if (!res.ok) {
    throw new Error('Access Token Google tidak valid atau sudah kedaluwarsa.');
  }

  const info = await res.json();
  cachedAccessToken = token;
  cachedUserEmail = info.email || 'Admin Google Drive';

  return {
    email: cachedUserEmail || 'Admin Google Drive',
    displayName: info.email || 'Panitia PSB',
    accessToken: token
  };
}

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const getConnectedAdminEmail = (): string | null => {
  return cachedUserEmail || auth.currentUser?.email || null;
};

export const googleLogout = async () => {
  try {
    await auth.signOut();
  } catch {
    // ignore signOut errors if GIS fallback was used
  }
  cachedAccessToken = null;
  cachedUserEmail = null;
};

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  createdTime?: string;
  size?: string;
}

/**
 * Finds or creates a dedicated PSB folder in the authenticated user's Google Drive.
 */
export async function ensurePSBDriveFolder(
  folderName = 'PSB_Trubus_Iman_2027_2028'
): Promise<{ id: string; name: string; webViewLink?: string }> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('NEEDS_AUTH');
  }

  const cleanFolderName = (folderName || 'PSB_Trubus_Iman_2027_2028').trim();
  const query = encodeURIComponent(
    `mimeType='application/vnd.google-apps.folder' and name='${cleanFolderName.replace(/'/g, "\\'")}' and trashed=false`
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,webViewLink)`,
    {
      headers: { Authorization: `Bearer ${token}` }
    }
  );

  if (searchRes.status === 401 || searchRes.status === 403) {
    cachedAccessToken = null;
    throw new Error('Sesi Google Drive telah berakhir atau izin belum diberikan. Silakan hubungkan ulang akun Google Drive Admin.');
  }

  if (!searchRes.ok) {
    throw new Error('Gagal memeriksa folder Google Drive.');
  }

  const searchData = await searchRes.json();
  if (searchData.files && searchData.files.length > 0) {
    const found = searchData.files[0];
    return {
      id: found.id,
      name: found.name,
      webViewLink: found.webViewLink || `https://drive.google.com/drive/folders/${found.id}`
    };
  }

  // Create folder if not found
  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: cleanFolderName,
        mimeType: 'application/vnd.google-apps.folder'
      })
    }
  );

  if (!createRes.ok) {
    throw new Error('Gagal membuat folder repositori PSB di Google Drive.');
  }

  const created = await createRes.json();
  return {
    id: created.id,
    name: created.name,
    webViewLink: created.webViewLink || `https://drive.google.com/drive/folders/${created.id}`
  };
}

/**
 * Converts a Base64 Data URL (e.g. data:image/jpeg;base64,...) into a Blob.
 */
function dataUrlToBlob(dataUrl: string, fallbackMime = 'application/octet-stream'): Blob {
  const parts = dataUrl.split(',');
  if (parts.length < 2) {
    return new Blob([dataUrl], { type: fallbackMime });
  }
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
  const binaryStr = atob(parts[1]);
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Generates a clean visual placeholder image Blob for pre-populated demo documents
 * that do not have a user-uploaded localDataUrl yet, ensuring demo applicants also
 * upload real viewable files to Google Drive when synced.
 */
async function createFallbackDocumentBlob(
  applicant: SantriApplicant,
  doc: UploadedDocumentMeta
): Promise<{ blob: Blob; mimeType: string; extension: string }> {
  const canvas = document.createElement('canvas');
  const isPhoto = doc.docType === 'foto';
  canvas.width = isPhoto ? 600 : 900;
  canvas.height = isPhoto ? 800 : 1200;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    const textContent = `BERKAS PERSYARATAN PSB PONDOK PESANTREN TRUBUS IMAN\nNo. Pendaftaran: ${applicant.registrationNumber}\nNama Santri: ${applicant.fullName}\nJenis Berkas: ${doc.label}\nNama File: ${doc.fileName}`;
    return {
      blob: new Blob([textContent], { type: 'text/plain' }),
      mimeType: 'text/plain',
      extension: '.txt'
    };
  }

  if (isPhoto) {
    const isRed = doc.label.toLowerCase().includes('merah') || applicant.level.includes('SD');
    ctx.fillStyle = isRed ? '#C8102E' : '#0057B7';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Silhouette & frame
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(300, 290, 95, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(300, 620, 190, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(6, 48, 30, 0.88)';
    ctx.fillRect(0, 680, 600, 120);

    ctx.fillStyle = '#E5C158';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(applicant.fullName, 300, 725);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '18px monospace';
    ctx.fillText(`${applicant.registrationNumber} · ${doc.label}`, 300, 760);
  } else {
    // Official Document Sheet rendering
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Header
    ctx.fillStyle = '#0B4F32';
    ctx.fillRect(0, 0, canvas.width, 160);
    ctx.fillStyle = '#C59B27';
    ctx.fillRect(0, 160, canvas.width, 10);

    ctx.fillStyle = '#E5C158';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('PONDOK PESANTREN TRUBUS IMAN', 50, 65);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '22px sans-serif';
    ctx.fillText('BERKAS PERSYARATAN PENDAFTARAN SANTRI - SANTRIWATI BARU (PSB)', 50, 105);
    ctx.font = '18px monospace';
    ctx.fillText(`Tahun Ajaran 2027-2028 · No. PSB: ${applicant.registrationNumber}`, 50, 138);

    // Body Box
    ctx.strokeStyle = '#0B4F32';
    ctx.lineWidth = 3;
    ctx.strokeRect(50, 210, 800, 920);

    ctx.fillStyle = '#0B4F32';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(doc.label.toUpperCase(), 90, 275);

    ctx.fillStyle = '#333333';
    ctx.font = '22px sans-serif';
    const lines = [
      `Nomor Pendaftaran : ${applicant.registrationNumber}`,
      `Nama Calon Santri : ${applicant.fullName}`,
      `NIK / NISN        : ${applicant.nik} / ${applicant.nisn}`,
      `Jenjang & Kategori: ${applicant.level} (${applicant.gender})`,
      `Tempat, Tgl Lahir : ${applicant.birthPlace}, ${applicant.birthDate}`,
      `Nama Orang Tua    : ${applicant.parentName}`,
      `Nomor WhatsApp    : ${applicant.whatsapp}`,
      `Asal Sekolah      : ${applicant.previousSchool}`,
      `Nama File Asli    : ${doc.fileName}`,
      `Waktu Unggah      : ${new Date(doc.uploadedAt).toLocaleString('id-ID')}`
    ];

    lines.forEach((line, idx) => {
      ctx.fillText(line, 90, 350 + idx * 52);
    });

    ctx.fillStyle = '#0B4F32';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('TERVERIFIKASI DALAM REPOSITORI GOOGLE DRIVE PANITIA PSB', 90, 1060);
  }

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        resolve({
          blob: blob || new Blob([''], { type: 'image/jpeg' }),
          mimeType: 'image/jpeg',
          extension: '.jpg'
        });
      },
      'image/jpeg',
      0.9
    );
  });
}

/**
 * Uploads a Blob or File directly to Google Drive using multipart upload.
 */
export async function uploadBlobToDrive(
  blob: Blob,
  fileName: string,
  mimeType: string,
  folderId?: string
): Promise<DriveFileItem> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('NEEDS_AUTH');
  }

  const metadata: Record<string, any> = {
    name: fileName,
    mimeType: mimeType || blob.type || 'application/octet-stream'
  };
  if (folderId) {
    metadata.parents = [folderId];
  }

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  form.append('file', blob);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,createdTime,size',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`
      },
      body: form
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal mengunggah berkas ke Google Drive: ${errText}`);
  }

  return await res.json();
}

/**
 * Uploads a browser File (e.g. Foto, KK, Akta, KTP, Rapor) directly to Google Drive.
 */
export async function uploadFileToDrive(
  file: File,
  folderId?: string,
  customName?: string
): Promise<DriveFileItem> {
  return uploadBlobToDrive(
    file,
    customName || file.name,
    file.type || 'application/octet-stream',
    folderId
  );
}

/**
 * Generates and uploads a complete Santri Registration Dossier JSON file to Google Drive.
 */
export async function uploadApplicantDossierToDrive(
  applicant: SantriApplicant,
  folderId?: string
): Promise<DriveFileItem> {
  const safeName = applicant.fullName.replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `Formulir_${applicant.registrationNumber}_${safeName}.json`;

  // Create a clean copy without huge base64 strings inside the JSON summary
  const cleanApplicant = {
    ...applicant,
    documents: (applicant.documents || []).map((d) => ({
      docType: d.docType,
      label: d.label,
      fileName: d.fileName,
      fileSize: d.fileSize,
      mimeType: d.mimeType,
      driveFileId: d.driveFileId,
      driveWebViewLink: d.driveWebViewLink,
      uploadedAt: d.uploadedAt
    }))
  };

  const dossierContent = JSON.stringify(
    {
      institusi: 'Pondok Pesantren Trubus Iman',
      tahunAjaran: '2027-2028',
      exportedAt: new Date().toISOString(),
      dataSantri: cleanApplicant
    },
    null,
    2
  );

  return uploadBlobToDrive(
    new Blob([dossierContent], { type: 'application/json' }),
    fileName,
    'application/json',
    folderId
  );
}

/**
 * Uploads ALL requirement documents (Pas Foto, KK, Akta, KTP Wali, Rapor) AND the JSON registration dossier
 * for a SantriApplicant into the Admin's Google Drive folder, returning the updated applicant with Drive links.
 */
export async function syncApplicantAndDocumentsToDrive(
  applicant: SantriApplicant,
  folderId: string,
  forceReupload = false
): Promise<{
  updatedApplicant: SantriApplicant;
  uploadedFilesCount: number;
}> {
  let uploadedFilesCount = 0;
  const safeSantriName = applicant.fullName.replace(/[^a-zA-Z0-9_-]/g, '_');
  const updatedDocs: UploadedDocumentMeta[] = [];

  for (const doc of applicant.documents || []) {
    if (doc.driveFileId && doc.driveWebViewLink && !forceReupload) {
      updatedDocs.push(doc);
      continue;
    }

    let blobToUpload: Blob;
    let finalMimeType = doc.mimeType || 'image/jpeg';
    let targetFileName = `${applicant.registrationNumber}_${safeSantriName}_${doc.docType.toUpperCase()}_${doc.fileName}`;

    if (doc.localDataUrl) {
      blobToUpload = dataUrlToBlob(doc.localDataUrl, finalMimeType);
    } else {
      const generated = await createFallbackDocumentBlob(applicant, doc);
      blobToUpload = generated.blob;
      finalMimeType = generated.mimeType;
      if (!targetFileName.toLowerCase().endsWith('.jpg') && !targetFileName.toLowerCase().endsWith('.jpeg')) {
        targetFileName = `${targetFileName.replace(/\.[^.]+$/, '')}${generated.extension}`;
      }
    }

    const uploadedDocFile = await uploadBlobToDrive(
      blobToUpload,
      targetFileName,
      finalMimeType,
      folderId
    );
    uploadedFilesCount++;

    updatedDocs.push({
      ...doc,
      driveFileId: uploadedDocFile.id,
      driveWebViewLink:
        uploadedDocFile.webViewLink ||
        `https://drive.google.com/file/d/${uploadedDocFile.id}/view`
    });
  }

  const applicantWithSyncedDocs: SantriApplicant = {
    ...applicant,
    documents: updatedDocs
  };

  // Now upload the registration dossier JSON with links to all uploaded documents
  const dossierFile = await uploadApplicantDossierToDrive(applicantWithSyncedDocs, folderId);
  uploadedFilesCount++;

  const finalApplicant: SantriApplicant = {
    ...applicantWithSyncedDocs,
    driveDossierFileId: dossierFile.id,
    driveDossierLink:
      dossierFile.webViewLink || `https://drive.google.com/file/d/${dossierFile.id}/view`
  };

  return {
    updatedApplicant: finalApplicant,
    uploadedFilesCount
  };
}

/**
 * Lists files inside the PSB Google Drive repository created by this application.
 */
export async function listPSBDriveFiles(folderId?: string): Promise<DriveFileItem[]> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('NEEDS_AUTH');
  }

  let q = 'trashed=false';
  if (folderId) {
    q += ` and '${folderId}' in parents`;
  }

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&pageSize=50&orderBy=createdTime desc&fields=files(id,name,mimeType,webViewLink,createdTime,size)`,
    {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  );

  if (res.status === 401 || res.status === 403) {
    cachedAccessToken = null;
    throw new Error('NEEDS_AUTH');
  }

  if (!res.ok) {
    throw new Error('Gagal memuat daftar berkas dari Google Drive.');
  }

  const data = await res.json();
  return data.files || [];
}

/**
 * Deletes a file from Google Drive. Must ONLY be invoked after explicit user confirmation dialog.
 */
export async function deleteDriveFile(fileId: string): Promise<void> {
  const token = await getAccessToken();
  if (!token) {
    throw new Error('NEEDS_AUTH');
  }

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (!res.ok) {
    throw new Error('Gagal menghapus berkas dari Google Drive.');
  }
}
