"""Daily update of data/dominance.json: BTC share of BTC + 18 large altcoins (no stablecoins), from CoinGecko.
The first run measures a scale factor against the Coin Metrics history so the series has no jump at the splice."""
import json, time, urllib.request, datetime as dt, statistics, sys

IDS = ['bitcoin', 'ethereum', 'ripple', 'litecoin', 'bitcoin-cash', 'cardano', 'dogecoin', 'solana', 'binancecoin', 'tron',
       'chainlink', 'polkadot', 'stellar', 'monero', 'ethereum-classic', 'avalanche-2', 'polygon-ecosystem-token', 'uniswap', 'cosmos']
PATH = 'data/dominance.json'

data = json.load(open(PATH))
start = dt.date.fromisoformat(data['start'])
end = dt.date.fromisoformat(data['end'])
today = dt.datetime.now(dt.timezone.utc).date()
if (today - end).days <= 1 and 'cg_scale' in data:
    print('Already up to date'); sys.exit(0)
days = 365 if 'cg_scale' not in data else min(365, (today - end).days + 3)

def fetch(cid):
    url = f'https://api.coingecko.com/api/v3/coins/{cid}/market_chart?vs_currency=usd&days={days}&interval=daily'
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'btc-cycle-signal', 'Accept': 'application/json'})
            return json.load(urllib.request.urlopen(req, timeout=30))
        except Exception as e:
            print(cid, 'attempt', attempt + 1, 'failed:', e); time.sleep(40)
    return None

caps = {}
for cid in IDS:
    j = fetch(cid)
    s = {}
    for ms, cap in (j or {}).get('market_caps', []):
        if ms % 86400000 or not cap: continue           # 00:00 UTC points = close of the previous day
        s[(dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc) - dt.timedelta(days=1)).date()] = cap
    caps[cid] = s
    print(cid, len(s), 'days')
    time.sleep(15)

btc = caps['bitcoin']
if len(btc) < 2:
    print('No Bitcoin data, nothing written'); sys.exit(1)

def d_cg(d):
    alt = sum(caps[c][d] for c in IDS[1:] if d in caps[c])
    return btc[d] / (btc[d] + alt)

D = data['D']
if 'cg_scale' not in data:                              # first run: match CoinGecko level to the existing history
    ratios = []
    for i, v in enumerate(D):
        d = start + dt.timedelta(days=i)
        if d in btc and d >= end - dt.timedelta(days=120): ratios.append(v / d_cg(d))
    if len(ratios) < 20:
        print('Not enough overlap to calibrate'); sys.exit(1)
    data['cg_scale'] = round(statistics.median(ratios), 6)
    print('scale', data['cg_scale'], 'from', len(ratios), 'days')

k = data['cg_scale']
d = end + dt.timedelta(days=1)
while d < today:
    D.append(round(d_cg(d) * k, 5) if d in btc else D[-1])
    d += dt.timedelta(days=1)
data['D'] = D
data['end'] = (start + dt.timedelta(days=len(D) - 1)).isoformat()
data['note'] = ('BTC share of BTC + 18 large altcoins (ETH, XRP, LTC, BCH, ADA, DOGE, SOL, BNB, TRX, LINK, DOT, XLM, XMR, ETC, '
                'AVAX, POL, UNI, ATOM), stablecoins excluded. Coin Metrics until 2026-05-23, then CoinGecko scaled to match.')
json.dump(data, open(PATH, 'w'), separators=(',', ':'))
print('Updated to', data['end'])
