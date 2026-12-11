import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@recall/shared', '@recall/types', '@recall/validators'],
  images: {
    unoptimized: true,
  },
  webpack: (config) => {
    config.resolve.alias.canvas = false;
    return config;
  },
};

export default nextConfig;
