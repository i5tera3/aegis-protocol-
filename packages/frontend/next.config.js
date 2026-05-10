/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  /**
   * Packages listed here are NOT bundled by Next.js — they are required at
   * runtime from node_modules on the server.  This is required for:
   *
   *   @kamino-finance/klend-sdk  — used only in /api/positions; has
   *     native binaries and CommonJS-only dependencies that cannot be
   *     processed by the Webpack/Turbopack client bundler.
   *
   * In Next.js 14 this lives under `experimental`; it moves to the top level
   * in Next.js 15 (`serverExternalPackages`).
   */
  experimental: {
    serverComponentsExternalPackages: ["@kamino-finance/klend-sdk"],
  },

  /**
   * Silence Webpack warning:
   *   Module not found: Can't resolve 'pino-pretty' in '.../pino/lib'
   *
   * pino does an optional `require('pino-pretty')` inside a try/catch — used
   * only by walletconnect's logger when pretty-printing is enabled.  It's
   * cosmetic; tell Webpack to leave it alone.
   */
  webpack: (config) => {
    config.externals = config.externals || [];
    config.externals.push("pino-pretty");
    return config;
  },
};

module.exports = nextConfig;
