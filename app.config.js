// Only the FTP build is served under /LSD/. Keep local development at /.
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...config.experiments, baseUrl: process.env.WEB_BASE_PATH || '' },
});
