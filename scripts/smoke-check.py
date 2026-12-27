from html.parser import HTMLParser
from pathlib import Path
import sys

class DocumentCheck(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.duplicate_ids = set()
    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        element_id = values.get("id")
        if element_id:
            if element_id in self.ids:
                self.duplicate_ids.add(element_id)
            self.ids.add(element_id)

html = Path("index.html").read_text(encoding="utf-8")
parser = DocumentCheck()
parser.feed(html)
parser.close()

required_ids = {
    "setup", "wallet", "network", "address", "balance",
    "send", "receiveAddress", "phrasePanel", "finishCreate",
    "multichainAddresses", "btcAddress", "tronAddress",
    "copyBtc", "copyTron"
}
missing = sorted(required_ids - parser.ids)
if missing:
    print("Missing required UI ids:", ", ".join(missing))
    sys.exit(1)
if parser.duplicate_ids:
    print("Duplicate HTML ids:", ", ".join(sorted(parser.duplicate_ids)))
    sys.exit(1)
for label in ("TESTNET ONLY", "Bitcoin Signet", "Tron Nile", "USDT"):
    if label not in html:
        print("Missing required wallet safety/support label:", label)
        sys.exit(1)
if 'src="./wallet.js"' not in html:
    print("Wallet module script not found")
    sys.exit(1)
print("CoinNova HTML smoke checks passed.")
