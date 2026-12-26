
window.CoinNova = {
  name: "CoinNova Friends Edition",
  version: "1.0.0",
  mode: "TESTNET_ONLY",

  networks: {
    bitcoin: {
      ethereumSepolia: {
    name: "Ethereum Sepolia Testnet",
    symbol: "ETH",
    network: "SEPOLIA",
    chainId: 11155111,
    realTransactions: false
},
      name: "Bitcoin Signet",
      symbol: "BTC",
      network: "signet"
    },
    usdtTrc20: {
      name: "Tron Nile Testnet",
      symbol: "USDT",
      network: "TRON_NILE"
    },
    usdtErc20: {
      name: "Ethereum Sepolia",
      symbol: "USDT",
      network: "SEPOLIA"
    },
    usdtBep20: {
      name: "BNB Smart Chain Testnet",
      symbol: "USDT",
      network: "BNB_TESTNET"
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
