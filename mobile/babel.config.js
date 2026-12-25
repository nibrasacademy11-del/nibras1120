// The compiler works out what a screen's callbacks read before they run. Without this setting it reads
// a value's inside while the value is still loading (payment.status before the payment came), and the screen stops.
module.exports = (api) => {
  api.cache(true);
  return { presets: [['babel-preset-expo', { 'react-compiler': { environment: { enableTreatFunctionDepsAsConditional: true } } }]] };
};
