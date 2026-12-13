"""Tiny Amazon Creators API client (stdlib only, no installs).

Credentials come from environment variables (GitHub secrets in Actions):
  AMAZON_CREDENTIAL_ID       Credential ID from Associates Central > Creators API
  AMAZON_CREDENTIAL_SECRET   Credential Secret (shown once when created)
  AMAZON_CREDENTIAL_VERSION  e.g. 3.1 (North America), 3.2 (EU), 3.3 (Far East)
Optional:
  AMAZON_PARTNER_TAG         tracking ID for API links (default conradotropaj-20)
  AMAZON_MARKETPLACE         default www.amazon.com
  AMAZON_TOKEN_URL           override the token endpoint

Docs: https://affiliate-program.amazon.com/creatorsapi/docs/en-us/introduction
"""
import base64
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

API_HOST = "https://creatorsapi.amazon"

# v3.x credentials use Login with Amazon; v2.x used Amazon Cognito.
TOKEN_URLS = {
    "3.1": "https://api.amazon.com/auth/o2/token",
    "3.2": "https://api.amazon.co.uk/auth/o2/token",
    "3.3": "https://api.amazon.co.jp/auth/o2/token",
    # Older 2.x credentials: set AMAZON_TOKEN_URL to the Cognito URL Amazon gave you.
}

# What we ask for on every product. No ratings or reviews: the API doesn't offer them.
# Sales rank by category is real Amazon data, shown only with its as-of time.
ITEM_RESOURCES = [
    "itemInfo.title",
    "browseNodeInfo.browseNodes",
    "browseNodeInfo.browseNodes.salesRank",
    "images.primary.large",
    "images.primary.medium",
    "images.variants.large",
    "offersV2.listings.price",
    "offersV2.listings.availability",
    "offersV2.listings.isBuyBoxWinner",
    "offersV2.listings.dealDetails",
]


def best_image(item):
    """Amazon's photo for this product: main large, then main medium, then the first
    large alternate view. Some listings come back without a large main photo."""
    images = item.get("images") or {}
    primary = images.get("primary") or {}
    for size in ("large", "medium"):
        url = (primary.get(size) or {}).get("url")
        if url:
            return url
    for v in images.get("variants") or []:
        url = (v.get("large") or {}).get("url")
        if url:
            return url
    return None


class AmazonAPIError(Exception):
    pass


class CreatorsAPI:
    def __init__(self):
        try:
            self.cid = os.environ["AMAZON_CREDENTIAL_ID"].strip()
            self.secret = os.environ["AMAZON_CREDENTIAL_SECRET"].strip()
        except KeyError as e:
            raise AmazonAPIError(f"Missing secret {e.args[0]}. Add it in GitHub: Settings > Secrets and variables > Actions.")
        self.version = os.environ.get("AMAZON_CREDENTIAL_VERSION", "3.1").strip() or "3.1"
        self.tag = os.environ.get("AMAZON_PARTNER_TAG", "").strip() or "conradotropaj-20"
        self.marketplace = os.environ.get("AMAZON_MARKETPLACE", "").strip() or "www.amazon.com"
        self.token_url = os.environ.get("AMAZON_TOKEN_URL", "").strip() or TOKEN_URLS.get(self.version)
        if not self.token_url:
            raise AmazonAPIError(f"Unknown credential version {self.version!r}; set AMAZON_TOKEN_URL.")
        self._token, self._expires = None, 0
        self._last_call = 0.0

    # ---------- auth ----------
    def token(self):
        if self._token and time.time() < self._expires - 60:
            return self._token
        if self.version.startswith("2."):
            body = urllib.parse.urlencode({"grant_type": "client_credentials", "scope": "creatorsapi/default"}).encode()
            basic = base64.b64encode(f"{self.cid}:{self.secret}".encode()).decode()
            headers = {"Content-Type": "application/x-www-form-urlencoded", "Authorization": f"Basic {basic}"}
        else:
            body = json.dumps({
                "grant_type": "client_credentials",
                "client_id": self.cid,
                "client_secret": self.secret,
                "scope": "creatorsapi::default",
            }).encode()
            headers = {"Content-Type": "application/json"}
        data = self._send(self.token_url, body, headers, what="getting an access token")
        self._token = data["access_token"]
        self._expires = time.time() + int(data.get("expires_in", 3600))
        return self._token

    # ---------- calls ----------
    def _send(self, url, body, headers, what):
        req = urllib.request.Request(url, data=body, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read().decode() or "{}")
        except urllib.error.HTTPError as e:
            detail = e.read().decode(errors="replace")[:600]
            raise AmazonAPIError(f"HTTP {e.code} while {what}: {detail}") from None

    def _call(self, op, payload):
        # Stay under the starting limit of 1 request per second.
        wait = 1.1 - (time.time() - self._last_call)
        if wait > 0:
            time.sleep(wait)
        auth = f"Bearer {self.token()}"
        if self.version.startswith("2."):
            auth += f", Version {self.version}"
        payload = {"partnerTag": self.tag, "marketplace": self.marketplace, **payload}
        headers = {"Content-Type": "application/json", "Authorization": auth, "x-marketplace": self.marketplace}
        for attempt in range(3):
            self._last_call = time.time()
            try:
                return self._send(f"{API_HOST}/catalog/v1/{op}", json.dumps(payload).encode(), headers, what=op)
            except AmazonAPIError as e:
                if "HTTP 429" in str(e) and attempt < 2:
                    time.sleep(3 * (attempt + 1))
                    continue
                raise

    def get_items(self, asins, resources=ITEM_RESOURCES):
        """Returns ({asin: item}, [errors]). Batches of 10, matched by asin."""
        items, errors = {}, []
        asins = list(dict.fromkeys(asins))
        for i in range(0, len(asins), 10):
            data = self._call("getItems", {"itemIds": asins[i:i + 10], "itemIdType": "ASIN",
                                           "resources": resources, "condition": "New"})
            for it in (data.get("itemResults") or data.get("itemsResult") or {}).get("items", []):
                items[it["asin"]] = it
            errors += data.get("errors") or []
        return items, errors

    def search(self, keywords, count=10, min_price=None, max_price=None):
        payload = {"keywords": keywords, "itemCount": count, "resources": ITEM_RESOURCES}
        if min_price:
            payload["minPrice"] = int(min_price * 100)
        if max_price:
            payload["maxPrice"] = int(max_price * 100)
        data = self._call("searchItems", payload)
        return (data.get("searchResult") or {}).get("items", [])


def summarize(item):
    """Flatten an API item into the few fields we store."""
    listings = (item.get("offersV2") or {}).get("listings") or []
    best = next((l for l in listings if l.get("isBuyBoxWinner")), listings[0] if listings else {})
    price = (best.get("price") or {})
    money = price.get("money") or {}
    basis = ((price.get("savingBasis") or {}).get("money") or {})
    avail = best.get("availability") or {}
    # Best (lowest) category rank among the browse nodes that carry one.
    nodes = [n for n in ((item.get("browseNodeInfo") or {}).get("browseNodes") or []) if n.get("salesRank")]
    top = min(nodes, key=lambda n: n["salesRank"]) if nodes else {}
    return {
        "asin": item.get("asin"),
        "title": ((item.get("itemInfo") or {}).get("title") or {}).get("displayValue"),
        "image": best_image(item),
        "url": item.get("detailPageURL"),
        "price": money.get("displayAmount"),
        "amount": money.get("amount"),
        "list_price": basis.get("displayAmount"),
        "availability": avail.get("type") or ("NO_OFFER" if not listings else None),
        "availability_msg": avail.get("message"),
        "deal": (best.get("dealDetails") or {}).get("badge"),
        "rank": top.get("salesRank"),
        "rank_in": top.get("displayName") or top.get("contextFreeName"),
    }
