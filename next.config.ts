import type { NextConfig } from 'next';
import { config } from './src/lib/config';
import { securityHeaders } from './src/lib/security-headers';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,

  async headers() {
    return securityHeaders({
      oracleUrl: config.oracleUrl,
      isDev: process.env.NODE_ENV === 'development',
    });
  },
};

export default nextConfig;
