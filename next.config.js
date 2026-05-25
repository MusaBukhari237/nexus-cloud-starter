/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Multipart / large actions; also keeps config aligned with Next docs for body limits.
    serverActions: {
      bodySizeLimit: "128mb",
    },
  },
};

module.exports = nextConfig;
