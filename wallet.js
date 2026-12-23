
// CoinNova Wallet Configuration
// Development: Testnet only

const CoinNova = {
  name: "CoinNova Friends Edition",
  version: "1.0.0",

  mode: "TESTNET_ONLY",

  networks: {
    bitcoin: {
      name: "Bitcoin Signet",
      symbol: "BTC",
      network: "signet",
      realTransactions: false
    },

    usdtTrc20: {
      name: "Tron Nile Testnet",
      symbol: "USDT",
      network: "TRON_NILE",
      realTransactions: false
    },

    usdtErc20: {
      name: "Ethereum Sepolia",
      symbol: "USDT",
      network: "SEPOLIA",
      realTransactions: false
    },

    usdtBep20: {
      name: "BNB Smart Chain Testnet",
      symbol: "USDT",
      network: "BNB_TESTNET",
      realTransactions: false
    }
  }
};

// Check supported networks
function getSupportedNetworks() {
  return Object.values(CoinNova.networks);
}

// Display network information
console.log("Welcome to CoinNova!");
console.log(getSupportedNetworks());

// Keep real transactions disabled during development
function isRealTransactionEnabled() {
  return false;
}
