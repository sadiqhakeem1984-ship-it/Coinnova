
window.CoinNova = {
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

    ethereumSepolia: {
      name: "Ethereum Sepolia Testnet",
      symbol: "ETH",
      network: "SEPOLIA",
      chainId: 11155111,
      realTransactions: false
    },

    usdtTrc20: {
      name: "Tron Nile Testnet",
      symbol: "USDT",
      network: "TRON_NILE",
      realTransactions: false
    },

    usdtErc20: {
      name: "USDT Ethereum Sepolia",
      symbol: "USDT",
      network: "SEPOLIA",
      chainId: 11155111,
      realTransactions: false
    },

    usdtBep20: {
      name: "BNB Smart Chain Testnet",
      symbol: "USDT",
      network: "BNB_TESTNET",
      chainId: 97,
      realTransactions: false
    }
  },

  getNetworks() {
    return Object.values(this.networks);
  },

  getStatus() {
    return "Testnet configuration loaded";
  }
};

console.log("CoinNova configuration ready");
