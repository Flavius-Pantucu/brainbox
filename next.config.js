/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Docker image: `node server.js` with only the traced dependencies.
  output: "standalone",
  // Set by the image build (the commit SHA): a client on the old build gets a
  // full reload instead of a broken client-side navigation after a deploy.
  deploymentId: process.env.DEPLOYMENT_ID || undefined,
};

module.exports = nextConfig;
