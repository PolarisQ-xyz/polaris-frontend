import { renderPwaIcon } from '@/lib/pwa-icon';

/** Icon variants listed in the web manifest (src/app/manifest.ts). */
const VARIANTS: Record<string, { size: number; inset: number }> = {
  '192': { size: 192, inset: 0.16 },
  '512': { size: 512, inset: 0.16 },
  'maskable-512': { size: 512, inset: 0.24 },
};

export const dynamic = 'force-static';

export function generateStaticParams() {
  return Object.keys(VARIANTS).map((variant) => ({ variant }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ variant: string }> }) {
  const { variant } = await params;
  const spec = VARIANTS[variant];
  if (!spec) return new Response('Not found', { status: 404 });
  return renderPwaIcon(spec.size, spec.inset);
}
