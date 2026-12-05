import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

/**
 * Automatically computes a deterministic build fingerprint across the source codebase
 * whenever the application is built or the server restarts after an update.
 * This ensures the Audio-Visual Guide automatically detects application updates.
 */
function computeSourceFingerprint(): string {
  const hash = crypto.createHash('sha1');
  const targets = [
    path.resolve(__dirname, 'package.json'),
    path.resolve(__dirname, 'server.ts'),
    path.resolve(__dirname, 'src')
  ];

  const walkAndHash = (targetPath: string) => {
    if (!fs.existsSync(targetPath)) return;
    const stat = fs.statSync(targetPath);
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(targetPath).sort();
      for (const entry of entries) {
        if (entry === 'node_modules' || entry === 'dist') continue;
        walkAndHash(path.join(targetPath, entry));
      }
    } else if (stat.isFile()) {
      hash.update(path.relative(__dirname, targetPath));
      hash.update(String(stat.size));
      hash.update(String(Math.floor(stat.mtimeMs)));
    }
  };

  for (const t of targets) {
    walkAndHash(t);
  }
  return hash.digest('hex').slice(0, 10);
}

export default defineConfig(() => {
  const buildFingerprint = computeSourceFingerprint();
  const publicSupabaseUrl =
    process.env.VITE_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    '';
  const publicSupabaseAnonKey =
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    '';
  const publicSupabaseBucket =
    process.env.VITE_SUPABASE_BUCKET_NAME ||
    process.env.NEXT_PUBLIC_SUPABASE_BUCKET_NAME ||
    process.env.SUPABASE_BUCKET_NAME ||
    'psb-trubus-iman-2027-2028';

  return {
    define: {
      __PSB_BUILD_FINGERPRINT__: JSON.stringify(buildFingerprint),
      __PSB_SUPABASE_URL__: JSON.stringify(publicSupabaseUrl),
      __PSB_SUPABASE_ANON_KEY__: JSON.stringify(publicSupabaseAnonKey),
      __PSB_SUPABASE_BUCKET__: JSON.stringify(publicSupabaseBucket),
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
